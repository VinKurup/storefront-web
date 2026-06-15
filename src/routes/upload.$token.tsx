import { createFileRoute } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  completeUpload,
  createUploadIntent,
  fetchIntakeState,
  finishIntake,
  type IntakeShotRequest,
  type IntakeState,
} from '#/lib/api';

export const Route = createFileRoute('/upload/$token')({
  component: UploadPage,
});

/** Read duration + dimensions off the file with a detached <video> element. */
function probeVideo(file: File): Promise<{ durationSeconds: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const meta = { durationSeconds: video.duration, width: video.videoWidth, height: video.videoHeight };
      URL.revokeObjectURL(url);
      resolve(meta);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("We couldn't read that video — try a different file"));
    };
    video.src = url;
  });
}

type SlotPhase = { state: 'idle' } | { state: 'uploading'; pct: number } | { state: 'done' } | { state: 'error'; message: string };

function UploadPage() {
  const { token } = Route.useParams();
  const [intake, setIntake] = useState<IntakeState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [phases, setPhases] = useState<Record<string, SlotPhase>>({});
  const [finishing, setFinishing] = useState(false);
  const [finished, setFinished] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    fetchIntakeState(token)
      .then((s) => {
        setIntake(s);
        if (s.status === 'SLOTS_FILLED') setFinished(true);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [token]);

  const setPhase = useCallback((requestId: string, phase: SlotPhase) => {
    setPhases((p) => ({ ...p, [requestId]: phase }));
  }, []);

  const handleFile = useCallback(
    async (request: IntakeShotRequest, file: File) => {
      try {
        setPhase(request.id, { state: 'uploading', pct: 0 });
        const meta = await probeVideo(file);
        const mimeType = file.type || 'video/mp4';
        const intent = await createUploadIntent(token, { requestId: request.id, mimeType, sizeBytes: file.size });

        // XHR for upload progress (fetch has no upload progress events).
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PUT', intent.signedUrl);
          xhr.setRequestHeader('Content-Type', mimeType);
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) setPhase(request.id, { state: 'uploading', pct: Math.round((e.loaded / e.total) * 100) });
          };
          xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
          xhr.onerror = () => reject(new Error('Upload failed — check your connection and tap to retry'));
          xhr.send(file);
        });

        await completeUpload(token, {
          requestId: request.id,
          path: intent.path,
          durationSeconds: meta.durationSeconds,
          width: meta.width,
          height: meta.height,
          mimeType,
        });
        setPhase(request.id, { state: 'done' });
        setIntake((s) =>
          s ? { ...s, requests: s.requests.map((r) => (r.id === request.id ? { ...r, fulfilled: true } : r)) } : s,
        );
      } catch (e) {
        setPhase(request.id, { state: 'error', message: (e as Error).message });
      }
    },
    [token, setPhase],
  );

  const handleFinish = useCallback(async () => {
    setFinishing(true);
    setMissing([]);
    try {
      const res = await finishIntake(token);
      if (res.complete) setFinished(true);
      else setMissing(res.missing ?? []);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setFinishing(false);
    }
  }, [token]);

  if (loadError) {
    return (
      <Shell>
        <p className="text-center text-sm text-red-600">{loadError}</p>
      </Shell>
    );
  }
  if (!intake) {
    return (
      <Shell>
        <p className="text-center text-sm text-[var(--color-muted)]">Loading…</p>
      </Shell>
    );
  }
  if (finished) {
    return (
      <Shell>
        <div className="text-center">
          <p className="mb-2 text-4xl">🎬</p>
          <h1 className="mb-2 font-serif text-xl font-bold text-[var(--color-primary)]">Got it — thank you!</h1>
          <p className="text-sm text-[var(--color-muted)]">
            We'll edit your video and send it back to you shortly. You can close this page.
          </p>
        </div>
      </Shell>
    );
  }

  const allDone = intake.requests.every((r) => r.fulfilled);

  return (
    <Shell>
      <h1 className="mb-1 font-serif text-xl font-bold text-[var(--color-primary)]">{intake.restaurantName}</h1>
      <p className="mb-6 text-sm text-[var(--color-muted)]">
        We need {intake.requests.length === 1 ? 'one quick clip' : `${intake.requests.length} quick clips`} for your next
        video. Film with your phone — vertical is best, but anything works.
      </p>

      <div className="space-y-4">
        {intake.requests.map((req, i) => (
          <ShotCard key={req.id} index={i + 1} request={req} phase={phases[req.id] ?? { state: req.fulfilled ? 'done' : 'idle' }} onFile={(f) => handleFile(req, f)} />
        ))}
      </div>

      {missing.length > 0 && (
        <p className="mt-4 text-sm text-amber-700">Still missing {missing.length} shot{missing.length > 1 ? 's' : ''} — scroll up to add {missing.length > 1 ? 'them' : 'it'}.</p>
      )}

      <button
        onClick={handleFinish}
        disabled={!allDone || finishing}
        className="mt-6 w-full rounded-xl bg-[var(--color-primary)] px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-40"
      >
        {finishing ? 'Sending…' : "That's everything 🎉"}
      </button>
    </Shell>
  );
}

function ShotCard({ index, request, phase, onFile }: { index: number; request: IntakeShotRequest; phase: SlotPhase; onFile: (f: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const done = phase.state === 'done' || request.fulfilled;
  return (
    <div className={`rounded-xl border p-4 ${done ? 'border-green-300 bg-green-50' : 'border-[var(--color-border)] bg-white'}`}>
      <div className="flex items-start gap-3">
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-green-600 text-white' : 'bg-[var(--color-surface)] text-[var(--color-primary)]'}`}>
          {done ? '✓' : index}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[var(--color-primary)]">{request.description}</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">~{request.targetSeconds} seconds</p>

          {!done && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onFile(f);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => inputRef.current?.click()}
                disabled={phase.state === 'uploading'}
                className="mt-3 w-full rounded-lg border border-[var(--color-primary)] px-3 py-2.5 text-sm font-semibold text-[var(--color-primary)] disabled:opacity-50"
              >
                {phase.state === 'uploading' ? `Uploading… ${phase.pct}%` : phase.state === 'error' ? 'Tap to retry' : '🎥 Film or pick a video'}
              </button>
              {phase.state === 'error' && <p className="mt-2 text-xs text-red-600">{phase.message}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--color-surface,#F5F5F5)]">
      <div className="mx-auto max-w-md px-4 py-8">{children}</div>
    </div>
  );
}
