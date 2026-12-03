#!/usr/bin/env python3
"""
YuE Studio (yue2_worker.py) 기반 한강선 · 서울 1호선 BGM 일괄 생성 스크립트
- night_series/nighthospital/tools/generate_music.py와 동일한 워커 프로토콜 사용
- 이미 존재하는 MP3는 건너뛰고 새 트랙만 생성 (--force 시 전체 재생성)
- 생성된 MP3는 src/assets/audio/bgm_*.mp3 로 저장됨
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
YUE_PYTHON = "/Users/mywellplus_release/Library/Application Support/YuE Studio/env/bin/python"
YUE_WORKER = "/Users/mywellplus_release/Library/Application Support/YuE Studio/src/tools/yue2_worker.py"

TRACKS = [
    # 기본 4곡
    {
        "id": "bgm_golden",
        "out": "src/assets/audio/bgm_golden.mp3",
        "seed": 5101,
        "style": "pure instrumental, no vocals, no singing, no speech, warm nostalgic acoustic guitar and soft electric piano, sunset city lo-fi chillhop, gentle brushed drums, Han River evening train ride",
    },
    {
        "id": "bgm_night",
        "out": "src/assets/audio/bgm_night.mp3",
        "seed": 5102,
        "style": "pure instrumental, no vocals, no singing, no speech, calm late night Seoul subway ambient jazz, warm Rhodes electric piano, soft upright bass, subtle vinyl warmth",
    },
    {
        "id": "bgm_rain",
        "out": "src/assets/audio/bgm_rain.mp3",
        "seed": 5103,
        "style": "pure instrumental, no vocals, no singing, no speech, melancholic rainy day solo piano and warm cello pads, gentle lo-fi atmosphere, watching rain through train window",
    },
    {
        "id": "bgm_snow",
        "out": "src/assets/audio/bgm_snow.mp3",
        "seed": 5104,
        "style": "pure instrumental, no vocals, no singing, no speech, serene winter night music box and felt piano, warm ambient strings, peaceful snowy city evening",
    },
    # 추가 10가지 다양한 스타일
    {
        "id": "bgm_lofi_cafe",
        "out": "src/assets/audio/bgm_lofi_cafe.mp3",
        "seed": 5201,
        "style": "pure instrumental, no vocals, no singing, no speech, cozy lo-fi hip hop beats, mellow Rhodes chords, dusty vinyl crackle, soft boom bap drums, warm bassline, relaxing evening commute",
    },
    {
        "id": "bgm_bossa_sunset",
        "out": "src/assets/audio/bgm_bossa_sunset.mp3",
        "seed": 5202,
        "style": "pure instrumental, no vocals, no singing, no speech, warm acoustic nylon guitar bossa nova, gentle brushed shaker percussion, soft upright bass, breezy riverside sunset",
    },
    {
        "id": "bgm_jazz_lounge",
        "out": "src/assets/audio/bgm_jazz_lounge.mp3",
        "seed": 5203,
        "style": "pure instrumental, no vocals, no singing, no speech, smooth late night jazz trio, expressive acoustic piano, walking double bass, soft brush drums, intimate city lounge",
    },
    {
        "id": "bgm_ambient_dawn",
        "out": "src/assets/audio/bgm_ambient_dawn.mp3",
        "seed": 5204,
        "style": "pure instrumental, no vocals, no singing, no speech, ethereal ambient synth pads, delicate harp arpeggios, shimmering atmospheric textures, peaceful morning mist over river",
    },
    {
        "id": "bgm_citypop_drive",
        "out": "src/assets/audio/bgm_citypop_drive.mp3",
        "seed": 5205,
        "style": "pure instrumental, no vocals, no singing, no speech, 1980s Japanese and Korean city pop instrumental, warm analog synths, clean chorus electric guitar, groovy slap bass, nostalgic neon",
    },
    {
        "id": "bgm_acoustic_folk",
        "out": "src/assets/audio/bgm_acoustic_folk.mp3",
        "seed": 5206,
        "style": "pure instrumental, no vocals, no singing, no speech, gentle fingerpicked acoustic guitar, warm solo cello melody, soft tambourine, nostalgic sunlit railway journey",
    },
    {
        "id": "bgm_synthwave_night",
        "out": "src/assets/audio/bgm_synthwave_night.mp3",
        "seed": 5207,
        "style": "pure instrumental, no vocals, no singing, no speech, dreamy chillwave and soft synthwave, warm analog pads, gentle arpeggiated bass, glowing city lights reflection on water",
    },
    {
        "id": "bgm_classical_piano",
        "out": "src/assets/audio/bgm_classical_piano.mp3",
        "seed": 5208,
        "style": "pure instrumental, no vocals, no singing, no speech, impressionist solo classical piano in the style of Debussy, flowing water arpeggios, tender poetic melody, contemplative mood",
    },
    {
        "id": "bgm_rainy_jazz",
        "out": "src/assets/audio/bgm_rainy_jazz.mp3",
        "seed": 5209,
        "style": "pure instrumental, no vocals, no singing, no speech, rainy midnight jazz ballad, warm tenor saxophone, muted trumpet, soft Rhodes piano, slow brushed drums, atmospheric noir",
    },
    {
        "id": "bgm_orchestral_hope",
        "out": "src/assets/audio/bgm_orchestral_hope.mp3",
        "seed": 5210,
        "style": "pure instrumental, no vocals, no singing, no speech, uplifting cinematic chamber orchestra, warm strings, soaring hopeful piano motif, peaceful resolution and sunrise",
    },
]


def convert_to_mp3(src_audio: Path, dst_mp3: Path):
    dst_mp3.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(src_audio),
            "-t", "42",
            "-af", "afade=t=in:st=0:d=1.5,afade=t=out:st=39.5:d=2.5,loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar", "44100", "-ac", "2", "-b:a", "128k",
            str(dst_mp3),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    todo = [t for t in TRACKS if args.force or not (ROOT / t["out"]).exists()]
    if not todo:
        print("SUMMARY: all BGM tracks already exist.", flush=True)
        return

    env = os.environ.copy()
    env.setdefault("YUE2_OUTPUT_DIR", str(ROOT / "tools" / "yue_out"))
    env.setdefault("HF_HUB_OFFLINE", "1")

    proc = subprocess.Popen(
        [YUE_PYTHON, "-u", YUE_WORKER],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        env=env,
    )

    try:
        for line in proc.stdout:
            s = line.strip()
            if not s:
                continue
            print(f"[YUE] {s}", flush=True)
            try:
                ev = json.loads(s)
            except json.JSONDecodeError:
                continue
            if ev.get("event") == "ready":
                break

        for t in todo:
            req = {
                "cmd": "generate",
                "style": t["style"],
                "lyrics": "[instrumental]\n[outro]\n",
                "instrumental": True,
                "cot": "off",
                "quality": "draft",
                "engines": "gpu",
                "max_tokens": 1000,
                "seed": t["seed"],
                "title": f"gl_{t['id']}",
            }
            print(f"[REQ] {t['id']}", flush=True)
            proc.stdin.write(json.dumps(req) + "\n")
            proc.stdin.flush()

            song_path = None
            for line in proc.stdout:
                s = line.strip()
                if not s:
                    continue
                if not s.startswith('{"event": "progress"'):
                    print(f"[YUE] {s}", flush=True)
                try:
                    ev = json.loads(s)
                except json.JSONDecodeError:
                    continue
                if ev.get("event") == "song":
                    p = Path(ev["path"])
                    cand = p / "audio.flac" if p.is_dir() else p
                    if not cand.exists() and p.is_dir():
                        flacs = list(p.glob("*.flac")) + list(p.glob("*.wav"))
                        if flacs:
                            cand = flacs[0]
                    song_path = cand
                elif ev.get("event") in ("failed", "error"):
                    print(f"[ERR] {t['id']}: {ev.get('message')}", file=sys.stderr, flush=True)
                    break
                elif ev.get("event") == "idle":
                    break

            if song_path and song_path.exists():
                convert_to_mp3(song_path, ROOT / t["out"])
                print(f"[OK] {t['id']} -> {t['out']} ({(ROOT / t['out']).stat().st_size} bytes)")
            else:
                print(f"[ERR] {t['id']}: audio output missing", file=sys.stderr)

        proc.stdin.write(json.dumps({"cmd": "quit"}) + "\n")
        proc.stdin.flush()
    finally:
        proc.wait(timeout=30)


if __name__ == "__main__":
    main()
