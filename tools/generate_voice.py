#!/usr/bin/env python3
"""Reusable local Qwen3-TTS (MLX) voice generator for Seoul Train HD.

Reads `tools/voice_manifest.json`, generates missing or changed clips one line at a
time using `mlx-audio` (`Qwen3-TTS-12Hz-1.7B-VoiceDesign-4bit`), applies atmosphere
post-processing via `ffmpeg`, and outputs lightweight MP3 files.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

FX_FILTERS = {
    "clean": "loudnorm=I=-16:TP=-1.5:LRA=11",
    "pa": "highpass=f=280,lowpass=f=3800,acompressor=threshold=-18dB:ratio=5,aecho=0.8:0.88:120|240:0.32|0.18,loudnorm=I=-16:TP=-1.5",
    "subway_pa": "highpass=f=260,lowpass=f=4200,acompressor=threshold=-18dB:ratio=4.5,aecho=0.8:0.86:95|190:0.24|0.12,loudnorm=I=-16:TP=-1.5",
}


def clip_hash(model_id: str, clip: dict, voice_cfg: dict) -> str:
    payload = json.dumps(
        {
            "model": model_id,
            "text": clip["text"],
            "voice": clip["voice"],
            "instruct": voice_cfg["instruct"],
            "seed": voice_cfg.get("seed"),
            "fx": clip.get("fx", "clean"),
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


def postprocess_to_mp3(wav_path: str, mp3_path: Path, fx_name: str):
    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    af = FX_FILTERS.get(fx_name, FX_FILTERS["clean"])
    cmd = [
        "ffmpeg", "-y", "-i", wav_path,
        "-af", af,
        "-ac", "1", "-ar", "24000",
        "-c:a", "libmp3lame", "-b:a", "96k",
        str(mp3_path),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main():
    parser = argparse.ArgumentParser(description="Generate local Qwen3-TTS voice clips from manifest.")
    parser.add_argument("--manifest", default="tools/voice_manifest.json")
    parser.add_argument("--only", help="Only generate clip with this id")
    parser.add_argument("--force", action="store_true", help="Regenerate even if cached")
    parser.add_argument("--verify", action="store_true", help="Verify all manifest clips exist")
    parser.add_argument("--dry-run", action="store_true", help="Show pending clips without running TTS")
    args = parser.parse_args()

    root = Path.cwd()
    manifest_path = root / args.manifest
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    model_id = manifest["model"]
    voices = manifest["voices"]
    clips = manifest["clips"]
    cache_path = manifest_path.parent / ".voice_cache.json"
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}

    if args.verify:
        missing = []
        total_bytes = 0
        for c in clips:
            p = root / c["out"]
            if not p.exists() or p.stat().st_size < 1000:
                missing.append(c["out"])
            else:
                total_bytes += p.stat().st_size
        if missing:
            print(f"VERIFY FAILED: missing/empty clips: {missing}", file=sys.stderr)
            sys.exit(1)
        print(f"VERIFY OK: {len(clips)} clips verified ({total_bytes / 1024:.1f} KB total)")
        return

    todo = []
    for c in clips:
        if args.only and c["id"] != args.only:
            continue
        vcfg = voices[c["voice"]]
        h = clip_hash(model_id, c, vcfg)
        out_path = root / c["out"]
        if not args.force and out_path.exists() and out_path.stat().st_size >= 1000 and cache.get(c["id"]) == h:
            continue
        todo.append((c, vcfg, h, out_path))

    print(f"Manifest: {len(clips)} total clips, {len(todo)} to generate.")
    if args.dry_run or not todo:
        for c, _, _, out_path in todo:
            print(f"  PENDING: {c['id']} -> {out_path}")
        return

    import mlx.core as mx
    import soundfile as sf
    from mlx_audio.tts.utils import load_model

    t_load = time.time()
    print(f"Loading model: {model_id} ...", flush=True)
    model = load_model(model_id)
    print(f"Model loaded in {time.time() - t_load:.1f}s (sr={model.sample_rate})", flush=True)

    t_all = time.time()
    for idx, (c, vcfg, h, out_path) in enumerate(todo, 1):
        seed = vcfg.get("seed")
        if seed is not None:
            mx.random.seed(int(seed))
        t0 = time.time()
        print(f"[{idx}/{len(todo)}] {c['id']} ({c['voice']}, fx={c.get('fx','clean')})...", flush=True)
        results = list(
            model.generate_voice_design(
                text=c["text"],
                language=c.get("language", manifest.get("language", "Korean")),
                instruct=vcfg["instruct"],
            )
        )
        if not results or len(results[0].audio) == 0:
            raise RuntimeError(f"Empty audio generated for {c['id']}")
        audio = results[0].audio
        dur = len(audio) / model.sample_rate
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp_wav = tmp.name
        try:
            sf.write(tmp_wav, audio, model.sample_rate)
            postprocess_to_mp3(tmp_wav, out_path, c.get("fx", "clean"))
        finally:
            if os.path.exists(tmp_wav):
                os.remove(tmp_wav)
        cache[c["id"]] = h
        cache_path.write_text(json.dumps(cache, indent=2, ensure_ascii=False), encoding="utf-8")
        dt = time.time() - t0
        print(f"  OK {dur:.2f}s audio in {dt:.1f}s -> {c['out']} ({out_path.stat().st_size} B)", flush=True)

    print(f"DONE: {len(todo)} clip(s) generated in {time.time() - t_all:.1f}s.")


if __name__ == "__main__":
    main()
