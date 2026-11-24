import type { LiveMediaPlayback, ResolvedMediaSource, StreamMediaSource } from "../../shared/types";

const sampleRate = 22_050;

export function createToneSample(frequency: number, seconds: number): string {
  const frameCount = Math.floor(sampleRate * seconds);
  const buffer = new ArrayBuffer(44 + frameCount * 2);
  const view = new DataView(buffer);

  writeText(view, 0, "RIFF");
  view.setUint32(4, 36 + frameCount * 2, true);
  writeText(view, 8, "WAVE");
  writeText(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(view, 36, "data");
  view.setUint32(40, frameCount * 2, true);

  for (let frame = 0; frame < frameCount; frame += 1) {
    const fade = Math.min(1, frame / (sampleRate * 0.12), (frameCount - frame) / (sampleRate * 0.2));
    const wave = Math.sin((2 * Math.PI * frequency * frame) / sampleRate);
    view.setInt16(44 + frame * 2, Math.round(wave * fade * 4_800), true);
  }

  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

function writeText(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

export function createDemoVideoSource(): () => Promise<ResolvedMediaSource> {
  let sourcePromise: Promise<ResolvedMediaSource> | null = null;
  return () => {
    sourcePromise ??= recordDemoVideo().then(async (url) => {
      if (await canPlayDemoVideo(url)) {
        window.addEventListener("pagehide", () => URL.revokeObjectURL(url), { once: true });
        return url;
      }
      URL.revokeObjectURL(url);
      return createCanvasVideoSource(6);
    }).catch((error: unknown) => {
      if (typeof HTMLCanvasElement.prototype.captureStream === "function") {
        return createCanvasVideoSource(6);
      }
      throw error;
    });
    return sourcePromise;
  };
}

function canPlayDemoVideo(url: string): Promise<boolean> {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;

  return new Promise((resolve) => {
    let timeout = 0;
    const finish = (playable: boolean): void => {
      window.clearTimeout(timeout);
      video.pause();
      video.removeAttribute("src");
      video.load();
      resolve(playable);
    };

    video.addEventListener("canplay", () => finish(true), { once: true });
    video.addEventListener("error", () => finish(false), { once: true });
    timeout = window.setTimeout(() => finish(false), 5_000);
    video.src = url;
    video.load();
  });
}

function createCanvasVideoSource(duration: number): StreamMediaSource {
  return {
    kind: "stream",
    duration,
    create: () => createCanvasVideoPlayback(duration),
  };
}

function createCanvasVideoPlayback(duration: number): LiveMediaPlayback {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo preparar el lienzo para la muestra de vídeo.");

  const stream = canvas.captureStream(24);
  let currentTime = 0;
  let frameId = 0;

  const drawFrame = (): void => {
    const progress = Math.max(0, Math.min(currentTime / duration, 1));
    drawDemoFrame(canvas, context, progress);
    frameId = requestAnimationFrame(drawFrame);
  };

  drawFrame();
  return {
    stream,
    setCurrentTime: (time) => { currentTime = time; },
    dispose: () => {
      cancelAnimationFrame(frameId);
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}

async function recordDemoVideo(): Promise<string> {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
    throw new Error("Este navegador no permite generar la muestra de vídeo. Prueba con una versión reciente de Chrome o Edge.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No se pudo preparar el lienzo para la muestra de vídeo.");
  }

  const stream = canvas.captureStream(24);
  const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find((candidate) => MediaRecorder.isTypeSupported(candidate));
  if (!mimeType) {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("Este navegador no admite un formato WebM compatible para la muestra de vídeo.");
  }

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType });
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error(error instanceof Error ? error.message : "No se pudo preparar el grabador WebM.");
  }
  const chunks: BlobPart[] = [];

  return new Promise<string>((resolve, reject) => {
    let frameId = 0;
    let stopTimer = 0;

    const cleanup = (): void => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(stopTimer);
      stream.getTracks().forEach((track) => track.stop());
    };

    recorder.addEventListener("dataavailable", (event: BlobEvent) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener("error", () => {
      cleanup();
      reject(new Error("Falló la creación de la muestra de vídeo."));
    }, { once: true });
    recorder.addEventListener("stop", () => {
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) {
        reject(new Error("El navegador no generó datos para la muestra de vídeo."));
        return;
      }
      resolve(URL.createObjectURL(blob));
    }, { once: true });

    const startedAt = performance.now();
    const drawFrame = (now: number): void => {
      const progress = ((now - startedAt) / 6_000) % 1;
      drawDemoFrame(canvas, context, progress);
      frameId = requestAnimationFrame(drawFrame);
    };

    drawFrame(startedAt);
    try {
      recorder.start();
      stopTimer = window.setTimeout(() => recorder.stop(), 6_000);
    } catch (error) {
      cleanup();
      reject(error instanceof Error ? error : new Error("No se pudo iniciar la grabación de la muestra de vídeo."));
    }
  });
}

function drawDemoFrame(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, progress: number): void {
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#261b43");
  gradient.addColorStop(0.52, "#b24f69");
  gradient.addColorStop(1, "#f1a86c");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const centerX = canvas.width * (0.32 + progress * 0.36);
  const centerY = canvas.height * (0.5 + Math.sin(progress * Math.PI * 2) * 0.13);
  const radius = 72 + Math.sin(progress * Math.PI * 4) * 10;
  const glow = context.createRadialGradient(centerX, centerY, 8, centerX, centerY, radius * 2.8);
  glow.addColorStop(0, "rgba(255, 226, 183, 0.95)");
  glow.addColorStop(1, "rgba(255, 226, 183, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.fillStyle = "rgba(255, 239, 211, 0.72)";
  context.fill();
  context.fillStyle = "rgba(255,255,255,0.84)";
  context.font = "500 28px Segoe UI, sans-serif";
  context.fillText("SONORA · LUZ EN MOVIMIENTO", 48, canvas.height - 48);
}
