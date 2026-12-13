import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/privacy/", "Privacy", "How PoseStrip handles your camera, photos, and website analytics.");

export default function PrivacyPage() {
  return <main id="main" className="shell content-page prose">
    <p className="eyebrow">Legal</p>
    <h1>Privacy</h1>
    <h2>Your camera and photos</h2>
    <p>PoseStrip requests camera access when you open the camera. It requests microphone access only when you open the duo camera. Captured and selected photos are processed in your browser and held in memory for the current session. Leaving the booth or starting over clears the session. Photos and completed strips are never sent to PoseStrip.</p>
    <h2>Shared sessions</h2>
    <p>A shared session lets friends add photos to your strip from their own devices, and take a duo photo together. Photos and, while a duo camera is on, live video and voice travel directly between the devices, encrypted, and are not stored on any server. A small signal service introduces the devices to each other: it sees the session code, a random connection ID, the name a guest typed and technical connection details such as IP addresses, and keeps none of them, except a marker that a session code was used and, for about a minute, how many sessions an IP address started. Only people the host allows can join, and the session ends when the host stops it or leaves the booth.</p>
    <h2>Saving and sharing</h2>
    <p>Downloads are saved by your browser. If you use your device’s share sheet, the app or service you choose handles the file under its own privacy policy.</p>
    <h2>Optional event statistics</h2>
    <p>A themed booth with statistics enabled offers a checkbox before you take or select photos. If you opt in, the booth sends a random session ID, the campaign ID, broad device type, timestamps and action or error categories. This excludes images, filenames and photo metadata. Uncheck the box to stop future events. The booth works either way.</p>
    <h2>Website requests</h2>
    <p>The hosting and statistics providers may process connection details such as IP address to deliver and protect the service.</p>
    <h2>Website analytics</h2>
    <p>On posestrip.web.id, we use Google Analytics to understand which pages people visit and how they found the site. Google Analytics can use cookies to measure visits. Our page view events exclude photos, filenames, and camera or editor contents.</p>
  </main>;
}
