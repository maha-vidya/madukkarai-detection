import { getAuthToken } from "@/lib/auth-token";

async function iceGatheringComplete(pc: RTCPeerConnection, timeoutMs = 5000) {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const done = () => {
      pc.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    const check = () => pc.iceGatheringState === "complete" && done();
    pc.addEventListener("icegatheringstatechange", check);
    window.setTimeout(done, timeoutMs);
  });
}

/**
 * Receive a WebRTC video stream through the backend's WHEP proxy.
 * Retries briefly while an on-demand drone source is starting (HTTP 404).
 * `onLost` fires if the connection drops later.
 */
export async function connectWhep(
  url: string,
  onLost: () => void,
): Promise<{ pc: RTCPeerConnection; stream: MediaStream }> {
  const pc = new RTCPeerConnection();
  pc.addTransceiver("video", { direction: "recvonly" });
  const stream = new Promise<MediaStream>((resolve) => {
    pc.ontrack = (e) => resolve(e.streams[0] ?? new MediaStream([e.track]));
  });

  try {
    await pc.setLocalDescription(await pc.createOffer());
    await iceGatheringComplete(pc);
    const offer = pc.localDescription?.sdp;
    if (!offer) throw new Error("Could not create the video request.");

    let answer = "";
    for (let attempt = 0; attempt < 4 && !answer; attempt++) {
      const token = getAuthToken();
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/sdp",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: offer,
      });
      if (res.ok) {
        answer = await res.text();
        break;
      }
      const message = await res
        .json()
        .then((d: { message?: string }) => d.message)
        .catch(() => undefined);
      if (res.status !== 404 || attempt === 3) {
        throw new Error(message ?? `Video connection failed (HTTP ${res.status}).`);
      }
      await new Promise((r) => window.setTimeout(r, 1500));
    }
    await pc.setRemoteDescription({ type: "answer", sdp: answer });

    const media = await Promise.race([
      stream,
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error("The video server sent no video track.")), 10000),
      ),
    ]);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") onLost();
    };
    return { pc, stream: media };
  } catch (e) {
    pc.close();
    throw e;
  }
}
