import { createFileRoute } from "@tanstack/react-router";
import { ScanConsole } from "@/components/threat/ScanConsole";

export const Route = createFileRoute("/video-detection")({
  head: () => ({
    meta: [
      { title: "Video Detection | Madukkarai Animal Threat Watch" },
      {
        name: "description",
        content: "Scan a recorded drone video for threat animals as a mission.",
      },
    ],
  }),
  component: () => (
    <ScanConsole
      sources={["file"]}
      title="Video Detection"
      description="Play a recorded drone video; frames are scanned while it plays and saved as a mission. Click a row to jump to that moment."
    />
  ),
});
