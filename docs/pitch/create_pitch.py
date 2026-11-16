"""Generate the official 29-second ARES Space Apps pitch video."""

from __future__ import annotations

import asyncio
import math
import subprocess
from functools import lru_cache
from pathlib import Path

import edge_tts
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = ROOT / "frontend" / "public"
WORK_DIR = ROOT / "docs" / "pitch" / "generated"
WIDTH, HEIGHT, FPS = 1280, 720, 30
ORANGE = "#ff955d"
CREAM = "#f7f5ef"
MINT = "#7de3d7"

NARRATION = (
    "Exploring Mars demands more than a map. ARES transforms authentic NASA data into an "
    "autonomous EVA survival planner for Gale Crater. With stereo HiRISE elevation, Curiosity's route, "
    "and real-time radiation logs, astronauts can explore in 2D and 3D, calculate safe energy-optimal routes, "
    "monitor vital oxygen, and trigger instant solar storm evacuations. ARES bridges planetary science "
    "and human survival for humanity's next giant leap."
)

SLIDES = [
    (0.00, 5.20, "home", "EXPLORE MARS SAFELY", "MISSION-READY EVA PLANNER", "Exploring Mars demands more than a map."),
    (5.20, 11.40, "planner", "AUTHENTIC NASA DATA", "ONE LIVING WORKSPACE", "ARES transforms HiRISE elevation, Curiosity's traverse, and RAD telemetry into an operational planner."),
    (11.40, 17.80, "planner", "SMART PATHFINDING", "A* & TSP OPTIMIZATION", "Plan science stops, avoid steep cliffs, and optimize journeys for maximum oxygen efficiency."),
    (17.80, 23.60, "planner", "SURVIVAL ON MARS", "SOLAR STORM EVACUATION", "Real-time metabolic oxygen modeling and instant emergency return routes if solar particle storms strike."),
    (23.60, 29.20, "home", "ARES: MARS AWAITS", "HUMANITY'S NEXT GIANT LEAP", "ARES bridges planetary science and human survival for humanity's next giant leap."),
]


@lru_cache(maxsize=None)
def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    for font_path in [
        Path("C:/Windows/Fonts") / name,
        Path("C:/Windows/Fonts/segoeui.ttf"),
        Path("C:/Windows/Fonts/arial.ttf"),
    ]:
        if font_path.is_file():
            return ImageFont.truetype(str(font_path), size)
    return ImageFont.load_default()


def cover(image: Image.Image, width: int, height: int, zoom: float, pan: float) -> Image.Image:
    scale = max(width / image.width, height / image.height) * zoom
    resized = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    max_x = max(0, resized.width - width)
    max_y = max(0, resized.height - height)
    left = round(max_x * pan)
    top = round(max_y * 0.45)
    return resized.crop((left, top, left + width, top + height))


def rounded_panel(base: Image.Image, box: tuple[int, int, int, int]) -> None:
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.rounded_rectangle(box, radius=24, fill=(8, 13, 11, 225), outline=(255, 149, 93, 120), width=2)
    base.alpha_composite(overlay)


def render_frame(sources: dict[str, Image.Image], time: float) -> Image.Image:
    slide = next((item for item in SLIDES if item[0] <= time < item[1]), SLIDES[-1])
    start, end, source_name, title, subtitle, caption = slide
    progress = max(0.0, min(1.0, (time - start) / (end - start)))
    background = cover(sources[source_name], WIDTH, HEIGHT, 1.02 + 0.025 * progress, 0.25 + 0.5 * progress)
    background = ImageEnhance.Brightness(background).enhance(0.42)
    background = background.filter(ImageFilter.GaussianBlur(radius=1.2)).convert("RGBA")

    # Dark cinematic gradient for crisp contrast
    shade = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    shade_draw = ImageDraw.Draw(shade)
    for x in range(WIDTH):
        alpha = round(200 * (1 - x / WIDTH) + 50)
        shade_draw.line((x, 0, x, HEIGHT), fill=(3, 7, 6, min(alpha, 225)))
    background.alpha_composite(shade)

    rounded_panel(background, (58, 68, 860, 595))
    draw = ImageDraw.Draw(background)
    draw.ellipse((78, 90, 116, 128), outline=ORANGE, width=3)
    draw.text((91, 95), "A", font=font("seguisb.ttf", 19), fill=CREAM)
    draw.text((132, 90), "ARES", font=font("seguisb.ttf", 26), fill=CREAM)
    draw.text((132, 120), "MARS SURFACE SYSTEMS", font=font("seguisb.ttf", 12), fill=MINT)

    draw.text((82, 185), title, font=font("seguisb.ttf", 52), fill=CREAM)
    draw.text((82, 252), subtitle, font=font("seguisb.ttf", 32), fill=ORANGE)
    draw.line((82, 315, 760, 315), fill=(255, 149, 93, 150), width=2)

    words = caption.split()
    lines, current = [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if draw.textlength(candidate, font=font("segoeui.ttf", 25)) > 680:
            lines.append(current)
            current = word
        else:
            current = candidate
    lines.append(current)
    draw.multiline_text((82, 350), "\n".join(lines), font=font("segoeui.ttf", 25), fill=CREAM, spacing=10)

    draw.rounded_rectangle((82, 515, 290, 550), radius=8, fill="#1d1410", outline=ORANGE)
    draw.text((96, 523), "NASA OPEN DATA · GALE", font=font("seguisb.ttf", 13), fill=ORANGE)
    draw.text((1000, 674), "AI-ASSISTED PITCH", font=font("seguisb.ttf", 14), fill=(255, 255, 255, 185))
    draw.text((58, 674), "NASA SPACE APPS CHALLENGE 2026", font=font("seguisb.ttf", 14), fill=(125, 227, 215, 210))
    return background.convert("RGB")


async def synthesize_voice(path: Path) -> None:
    communicator = edge_tts.Communicate(NARRATION, "en-US-GuyNeural", rate="+11%", pitch="-2Hz")
    await communicator.save(str(path))


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    sources = {
        "home": Image.open(ROOT / "docs" / "images" / "ares-home.png").convert("RGB"),
        "planner": Image.open(ROOT / "docs" / "images" / "ares-planner.png").convert("RGB"),
    }
    voice_path = WORK_DIR / "ares-pitch-voice.mp3"
    silent_video = WORK_DIR / "ares-pitch-silent.mp4"
    output_video = OUTPUT_DIR / "ares-space-apps-pitch.mp4"

    print("1/3 Synthesizing high-clarity voiceover...")
    asyncio.run(synthesize_voice(voice_path))

    print("2/3 Rendering 29-second video frames...")
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    writer = imageio_ffmpeg.write_frames(
        str(silent_video), (WIDTH, HEIGHT), fps=FPS, codec="libx264",
        output_params=["-pix_fmt", "yuv420p", "-crf", "20", "-preset", "fast", "-movflags", "+faststart"],
    )
    writer.send(None)
    total_frames = math.ceil(SLIDES[-1][1] * FPS)
    for frame_number in range(total_frames):
        writer.send(render_frame(sources, frame_number / FPS).tobytes())
    writer.close()

    print("3/3 Multiplexing audio and video...")
    subprocess.run(
        [ffmpeg, "-y", "-i", str(silent_video), "-i", str(voice_path), "-c:v", "copy",
         "-af", "apad", "-c:a", "aac", "-b:a", "128k", "-t", "29.2",
         "-movflags", "+faststart", str(output_video)],
        check=True,
    )
    print(f"SUCCESS: Video pitch generated at {output_video}")


if __name__ == "__main__":
    main()
