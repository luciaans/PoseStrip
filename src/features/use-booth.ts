"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type RefObject } from "react";
import { framePhotoCount, type Frame } from "@/core/frames";
import { createPhoto, decodePhoto, exportStrip, releaseCanvas, type Edit, type ExportType, type Photo, type Story } from "@/core/photo";
import type { BoothEvent } from "../../supabase/functions/_shared/telemetry";

type Activity =
  | { phase: "idle" }
  | { phase: "permission" }
  | { phase: "preview" }
  | { phase: "countdown"; seconds: number }
  | { phase: "uploading" }
  | { phase: "exporting" };

// The session always holds the largest layout, so switching frames never drops a photo.
const maxSlots = 4;

// A function change reads the newest edit, so gesture events that arrive between renders still add up.
export type EditChange = Partial<Edit> | ((edit: Edit) => Partial<Edit>);

type Session = { active: number; photos: (Photo | null)[] };
type SessionAction =
  | { type: "reset" }
  | { type: "select"; slot: number }
  | { type: "add"; slots: number; photos: { slot: number; photo: Photo }[] }
  | { type: "fill"; slots: number; photo: Photo }
  | { type: "edit"; change: EditChange }
  | { type: "remove"; slot: number };

function emptySession(): Session {
  return { active: 0, photos: Array<Photo | null>(maxSlots).fill(null) };
}

function reducer(state: Session, action: SessionAction): Session {
  switch (action.type) {
    case "reset": return emptySession();
    case "select": return { ...state, active: action.slot };
    case "add": {
      const photos = [...state.photos];
      for (const { slot, photo } of action.photos) photos[slot] = photo;
      const next = photos.slice(0, action.slots).findIndex((photo) => !photo);
      return { photos, active: next === -1 ? action.photos.at(-1)!.slot : next };
    }
    case "fill": {
      // A photo from a guest goes to the first empty slot and leaves what the host is editing alone.
      const slot = state.photos.slice(0, action.slots).findIndex((photo) => !photo);
      if (slot === -1) return state;
      const photos = [...state.photos];
      photos[slot] = action.photo;
      const next = photos.slice(0, action.slots).findIndex((photo) => !photo);
      return { photos, active: state.active === slot ? (next === -1 ? slot : next) : state.active };
    }
    case "edit": {
      const photo = state.photos[state.active];
      if (!photo) return state;
      const photos = [...state.photos];
      photos[state.active] = { ...photo, edit: { ...photo.edit, ...(typeof action.change === "function" ? action.change(photo.edit) : action.change) } };
      return { ...state, photos };
    }
    case "remove": return { active: action.slot, photos: state.photos.map((photo, index) => index === action.slot ? null : photo) };
  }
}

export function cameraMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Camera access was blocked. Allow it in your browser settings or upload photos.";
  if (name === "NotFoundError") return "No camera was found. You can upload photos instead.";
  if (name === "NotReadableError" || name === "AbortError") return "The camera is busy. Close other apps using it or upload photos.";
  return "The camera could not start. Try again or upload photos.";
}

type Output = { file: File; url: string; shareAvailable: boolean };

function setVideoStream(video: RefObject<HTMLVideoElement | null>, stream: MediaStream | null) {
  if (video.current) video.current.srcObject = stream;
}

// With `sink`, a captured photo goes to the sink instead of this session. The sink owns the photo from then on.
export function useBooth(frame: Frame, video: RefObject<HTMLVideoElement | null>, track: (event: BoothEvent, attempt?: string, error?: "camera" | "upload" | "export") => void, sink?: (photo: Photo) => void) {
  const [session, dispatch] = useReducer(reducer, undefined, emptySession);
  const photoCount = framePhotoCount(frame);
  const photos = useMemo(() => session.photos.slice(0, photoCount), [session.photos, photoCount]);
  const [activity, setActivity] = useState<Activity>({ phase: "idle" });
  const [message, setMessage] = useState("");
  const [output, setOutput] = useState<Output>();
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [ready, setReady] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const operation = useRef(0);
  const countdown = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvases = useRef(new Set<HTMLCanvasElement>());
  const resultUrl = useRef<string | undefined>(undefined);
  const running = useRef(false);
  const latestPhotos = useRef(photos);
  useEffect(() => { latestPhotos.current = photos; }, [photos]);

  const clearTimer = useCallback(() => {
    if (countdown.current !== null) clearTimeout(countdown.current);
    countdown.current = null;
  }, []);

  const invalidate = useCallback(() => {
    operation.current++;
    running.current = false;
    clearTimer();
    for (const item of stream.current?.getTracks() ?? []) item.stop();
    stream.current = null;
    setVideoStream(video, null);
  }, [clearTimer, video]);

  const dispose = useCallback(() => {
    invalidate();
    for (const canvas of canvases.current) releaseCanvas(canvas);
    canvases.current.clear();
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
    resultUrl.current = undefined;
  }, [invalidate]);

  const reset = useCallback(() => {
    dispose();
    setReady(false);
    setActivity({ phase: "idle" });
    setOutput(undefined);
    setMessage("");
    dispatch({ type: "reset" });
  }, [dispose]);

  useEffect(() => {
    function suspend() {
      if (!stream.current && !running.current) return;
      invalidate();
      setReady(false);
      setActivity({ phase: "idle" });
    }
    function onVisibility() { if (document.hidden) suspend(); }
    window.addEventListener("pagehide", reset);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      dispose();
      window.removeEventListener("pagehide", reset);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [dispose, invalidate, reset]);

  function discardOutput() {
    if (resultUrl.current) {
      URL.revokeObjectURL(resultUrl.current);
      setMessage("");
    }
    resultUrl.current = undefined;
    setOutput(undefined);
  }

  function stop() {
    invalidate();
    setReady(false);
    setActivity({ phase: "idle" });
  }

  async function startCamera(direction = facing) {
    invalidate();
    const op = operation.current;
    running.current = true;
    setFacing(direction);
    setReady(false);
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      running.current = false;
      setActivity({ phase: "idle" });
      setMessage("Camera access is unavailable here. Open PoseStrip in Safari or Chrome, or upload photos.");
      track("session_error", undefined, "camera");
      return;
    }
    setActivity({ phase: "permission" });
    try {
      const available = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      if (op !== operation.current) return;
      const knownMultiple = available.filter((device) => device.kind === "videoinput").length > 1;
      const preferredVideo = { facingMode: { ideal: direction }, width: { ideal: 1600 }, height: { ideal: 1200 } };
      const media = await navigator.mediaDevices.getUserMedia({
        video: knownMultiple ? { ...preferredVideo, facingMode: { exact: direction } } : preferredVideo,
        audio: false,
      }).catch((error: unknown) => {
        // Firefox does not make OverconstrainedError a DOMException, so only the name is reliable.
        if (op !== operation.current || !knownMultiple || (error as Error | undefined)?.name !== "OverconstrainedError") {
          throw error;
        }
        return navigator.mediaDevices.getUserMedia({ video: preferredVideo, audio: false });
      });
      if (op !== operation.current || !video.current) {
        media.getTracks().forEach((item) => item.stop());
        return;
      }
      stream.current = media;
      const camera = media.getVideoTracks()[0];
      const actualDirection = camera?.getSettings().facingMode;
      if (actualDirection === "user" || actualDirection === "environment") setFacing(actualDirection);
      camera?.addEventListener("ended", () => {
        if (op !== operation.current) return;
        stop();
        setMessage("The camera stopped. Reopen it or upload photos.");
      }, { once: true });
      setVideoStream(video, media);
      await video.current.play();
      if (op !== operation.current) return;
      running.current = false;
      setActivity({ phase: "preview" });
      track("camera_permission_granted");
    } catch (error) {
      if (op !== operation.current) return;
      stop();
      setMessage(cameraMessage(error));
      track(error instanceof DOMException && error.name === "NotAllowedError" ? "camera_permission_denied" : "session_error", undefined, "camera");
    }
  }

  function releasePhoto(photo: Photo | null) {
    if (photo && canvases.current.delete(photo.canvas)) releaseCanvas(photo.canvas);
  }

  function storePhotos(items: { slot: number; photo: Photo }[]) {
    discardOutput();
    for (const { slot, photo } of items) {
      releasePhoto(session.photos[slot]);
      canvases.current.add(photo.canvas);
    }
    dispatch({ type: "add", slots: photoCount, photos: items });
  }

  function capture(delay: number) {
    if (activity.phase !== "preview" || running.current || !video.current?.videoWidth) return;
    running.current = true;
    const op = operation.current;
    function tick(seconds: number) {
      if (op !== operation.current) return;
      if (seconds) {
        setActivity({ phase: "countdown", seconds });
        countdown.current = setTimeout(() => tick(seconds - 1), 1000);
        return;
      }
      clearTimer();
      running.current = false;
      const source = video.current;
      if (!source?.videoWidth || !stream.current?.active) {
        stop();
        setMessage("The camera preview stopped. Reopen the camera to try again.");
        return;
      }
      try {
        const photo = createPhoto(source, source.videoWidth, source.videoHeight, facing === "user");
        if (sink) {
          sink(photo);
          setActivity({ phase: "preview" });
          return;
        }
        storePhotos([{ slot: session.active, photo }]);
        setMessage(`Photo ${session.active + 1} captured.`);
        track("capture_completed");
        if (photos.every((photo, index) => photo || index === session.active)) stop();
        else setActivity({ phase: "preview" });
      } catch {
        stop();
        setMessage("The photo could not be captured. Try again or upload one.");
        track("session_error", undefined, "camera");
      }
    }
    tick(delay);
  }

  function cancelCountdown() {
    clearTimer();
    running.current = false;
    setActivity({ phase: "preview" });
  }

  async function upload(files: File[]) {
    if (!files.length || activity.phase === "uploading") return;
    stop();
    const op = operation.current;
    running.current = true;
    setActivity({ phase: "uploading" });
    setMessage("");
    track("upload_fallback_used");
    const targets = [session.active, ...photos.flatMap((photo, index) => !photo && index !== session.active ? [index] : [])];
    const accepted: { slot: number; photo: Photo }[] = [];
    const errors: string[] = [];
    try {
      for (const file of files.slice(0, targets.length)) {
        try {
          const photo = await decodePhoto(file);
          if (op !== operation.current) {
            releaseCanvas(photo.canvas);
            return;
          }
          accepted.push({ slot: targets[accepted.length], photo });
          canvases.current.add(photo.canvas);
        } catch (error) {
          if (op !== operation.current) return;
          errors.push(error instanceof Error ? error.message : "A photo could not be opened.");
        }
      }
      if (accepted.length) storePhotos(accepted);
      const notices = [accepted.length ? `${accepted.length} photo${accepted.length === 1 ? "" : "s"} added.` : "", ...new Set(errors)];
      if (files.length > targets.length) notices.push("Extra photos were skipped because there were no more available slots.");
      setMessage(notices.filter(Boolean).join(" "));
      if (errors.length) track("session_error", undefined, "upload");
    } finally {
      if (op !== operation.current) accepted.forEach(({ photo }) => releasePhoto(photo));
      else stop();
    }
  }

  // A photo sent by a guest of a shared session.
  async function addPhoto(file: File): Promise<"added" | "full" | "invalid"> {
    if (latestPhotos.current.every(Boolean)) return "full";
    let photo: Photo;
    try { photo = await decodePhoto(file); } catch { return "invalid"; }
    discardOutput();
    canvases.current.add(photo.canvas);
    dispatch({ type: "fill", slots: photoCount, photo });
    return "added";
  }

  function select(slot: number) {
    if (activity.phase === "countdown" || activity.phase === "uploading" || activity.phase === "exporting") return;
    dispatch({ type: "select", slot });
  }

  function edit(change: EditChange) {
    discardOutput();
    dispatch({ type: "edit", change });
  }

  function remove() {
    discardOutput();
    releasePhoto(session.photos[session.active]);
    dispatch({ type: "remove", slot: session.active });
  }

  async function compose(format: ExportType, smaller: boolean, story?: Story) {
    if (running.current || photos.some((photo) => !photo)) return;
    stop();
    const op = operation.current;
    running.current = true;
    const attempt = crypto.randomUUID?.();
    discardOutput();
    setMessage("");
    setActivity({ phase: "exporting" });
    track("export_attempted", attempt);
    try {
      const blob = await exportStrip(frame, photos, format, smaller, story);
      if (op !== operation.current) return;
      const file = new File([blob], `posestrip-${frame.id}${story ? "-story" : ""}.${format === "image/png" ? "png" : "jpg"}`, { type: blob.type });
      const url = URL.createObjectURL(file);
      resultUrl.current = url;
      let shareAvailable = false;
      try {
        shareAvailable = typeof navigator.share === "function" && Boolean(navigator.canShare?.({ files: [file] }));
      } catch { /* The download link is also available. */ }
      setOutput({ file, url, shareAvailable });
      setMessage("Your strip is ready to save.");
      track("composition_completed");
      track("export_completed", attempt);
    } catch {
      if (op !== operation.current) return;
      setMessage("Your strip could not be saved. Try again or choose a smaller file.");
      track("session_error", attempt, "export");
    } finally {
      if (op === operation.current) stop();
    }
  }

  // Call before switching to a frame with `slots` photo slots.
  function fitFrame(slots: number) {
    discardOutput();
    dispatch({ type: "select", slot: Math.min(session.active, slots - 1) });
  }

  const hidden = session.photos.slice(photoCount).filter(Boolean).length;

  return { session: { active: session.active, photos }, hidden, fitFrame, activity, message, setMessage, output, facing, ready, setReady, startCamera, stop, reset, capture, cancelCountdown, upload, addPhoto, select, edit, remove, compose, discardOutput };
}
