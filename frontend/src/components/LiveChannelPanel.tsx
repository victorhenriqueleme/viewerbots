import { Button, Card, CardBody, CardHeader } from "@heroui/react";
import {
  getLiveEmbedConfig,
  platformLabels,
  StreamingPlatform,
} from "../app/functions/StreamingPlatforms";

interface LiveChannelPanelProps {
  platform: StreamingPlatform;
  channelInput: string;
}

export function LiveChannelPanel({
  platform,
  channelInput,
}: LiveChannelPanelProps) {
  const browserHost =
    typeof window === "undefined" ? "localhost" : window.location.hostname;
  const embed = getLiveEmbedConfig(platform, channelInput, browserHost);
  const platformLabel = platformLabels[platform];

  return (
    <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
      <CardHeader className="flex flex-col items-start gap-1 pb-2">
        <h2 className="text-2xl font-semibold text-default-900">
          Live Channel
        </h2>
        <p className="text-sm text-default-500">
          {platformLabel}
          {embed.normalizedChannel ? ` / ${embed.normalizedChannel}` : ""}
        </p>
      </CardHeader>
      <CardBody className="space-y-4">
        {embed.helpText && (
          <p className="rounded-lg border border-default-200 p-3 text-sm text-default-600">
            {embed.helpText}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="overflow-hidden rounded-lg border border-default-200 bg-black">
            {embed.videoUrl ? (
              <iframe
                title={`${platformLabel} live video`}
                src={embed.videoUrl}
                className="aspect-video w-full"
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="flex aspect-video items-center justify-center p-6 text-center text-sm text-default-400">
                Video embed is not available for this platform/input.
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-lg border border-default-200 bg-background">
            {embed.chatUrl ? (
              <iframe
                title={`${platformLabel} live chat`}
                src={embed.chatUrl}
                className="h-[520px] w-full"
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
              />
            ) : (
              <div className="flex h-[520px] items-center justify-center p-6 text-center text-sm text-default-500">
                Live chat embed is not available for this platform/input.
              </div>
            )}
          </div>
        </div>

        {embed.externalUrl && (
          <Button
            as="a"
            href={embed.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="bordered"
          >
            Open on {platformLabel}
          </Button>
        )}
      </CardBody>
    </Card>
  );
}
