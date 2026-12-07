import { createFileRoute } from "@tanstack/react-router";
import { ScanConsole } from "@/components/threat/ScanConsole";

export const Route = createFileRoute("/webcam")({
  head: () => ({
    meta: [
      { title: "Live Drone / Webcam | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Scan the live drone or webcam feed for threat animals as a mission.",
      },
    ],
  }),
  component: () => (
    <ScanConsole
      sources={["drone", "live"]}
      title="Live Drone / Webcam"
      description="Live YOLOE scan of the drone camera or a webcam. Each run is saved as a mission; threat animals raise alerts."
    />
  ),
});
