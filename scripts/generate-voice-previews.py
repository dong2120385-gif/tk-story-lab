"""Generate short, deterministic voice-library previews for the web app."""

import asyncio
from pathlib import Path

import edge_tts


TEXT = "你好这是我的声音样本"
OUTPUT = Path(__file__).resolve().parents[1] / "public" / "voice-previews"

PROFILES = {
    "male": [
        ("zh-CN-YunyangNeural", "-18%", "-10Hz"),
        ("zh-CN-YunjianNeural", "-6%", "-6Hz"),
        ("zh-CN-YunxiNeural", "+4%", "+2Hz"),
        ("zh-HK-WanLungNeural", "-10%", "-12Hz"),
        ("zh-CN-YunxiNeural", "+5%", "+4Hz"),
        ("zh-CN-YunyangNeural", "+8%", "+10Hz"),
        ("zh-CN-YunjianNeural", "-2%", "-18Hz"),
        ("zh-CN-YunxiNeural", "-14%", "-4Hz"),
        ("zh-HK-WanLungNeural", "+2%", "+8Hz"),
        ("zh-CN-YunjianNeural", "+15%", "+12Hz"),
    ],
    "female": [
        ("zh-CN-XiaoxiaoNeural", "-12%", "-4Hz"),
        ("zh-CN-XiaoyiNeural", "+12%", "+8Hz"),
        ("zh-CN-XiaoxiaoNeural", "-5%", "-2Hz"),
        ("zh-HK-HiuGaaiNeural", "+4%", "+4Hz"),
        ("zh-CN-shaanxi-XiaoniNeural", "+10%", "+12Hz"),
        ("zh-HK-HiuMaanNeural", "-15%", "-10Hz"),
        ("zh-CN-liaoning-XiaobeiNeural", "+2%", "+2Hz"),
        ("zh-HK-HiuGaaiNeural", "-8%", "-8Hz"),
        ("zh-CN-XiaoyiNeural", "+18%", "+15Hz"),
        ("zh-CN-XiaoxiaoNeural", "-2%", "+10Hz"),
    ],
    "child": [
        ("zh-CN-YunxiaNeural", "+15%", "+25Hz"),
        ("zh-CN-YunxiNeural", "+20%", "+32Hz"),
        ("zh-CN-XiaoyiNeural", "+18%", "+28Hz"),
        ("zh-CN-YunxiaNeural", "+5%", "+16Hz"),
        ("zh-CN-shaanxi-XiaoniNeural", "+22%", "+30Hz"),
        ("zh-CN-YunxiNeural", "+16%", "+24Hz"),
        ("zh-HK-HiuGaaiNeural", "+12%", "+25Hz"),
        ("zh-CN-YunjianNeural", "+24%", "+18Hz"),
        ("zh-HK-HiuMaanNeural", "+10%", "+20Hz"),
        ("zh-CN-liaoning-XiaobeiNeural", "+25%", "+34Hz"),
    ],
    "narrator": [
        ("zh-CN-YunyangNeural", "-14%", "-12Hz"),
        ("zh-CN-XiaoxiaoNeural", "-10%", "-5Hz"),
        ("zh-CN-YunjianNeural", "-20%", "-15Hz"),
        ("zh-CN-XiaoxiaoNeural", "-12%", "-7Hz"),
        ("zh-HK-WanLungNeural", "-18%", "-18Hz"),
        ("zh-CN-YunyangNeural", "+2%", "+2Hz"),
        ("zh-CN-YunxiNeural", "-8%", "-8Hz"),
        ("zh-HK-HiuGaaiNeural", "-4%", "-3Hz"),
        ("zh-CN-XiaoyiNeural", "+6%", "+4Hz"),
        ("zh-CN-liaoning-XiaobeiNeural", "-15%", "-10Hz"),
    ],
    "elder": [
        ("zh-CN-YunyangNeural", "-28%", "-30Hz"),
        ("zh-CN-YunjianNeural", "-24%", "-24Hz"),
        ("zh-CN-YunjianNeural", "-25%", "-28Hz"),
        ("zh-HK-WanLungNeural", "-22%", "-32Hz"),
        ("zh-CN-XiaoxiaoNeural", "-28%", "-22Hz"),
        ("zh-CN-YunxiNeural", "-30%", "-35Hz"),
        ("zh-CN-YunyangNeural", "-20%", "-20Hz"),
        ("zh-CN-liaoning-XiaobeiNeural", "-24%", "-18Hz"),
        ("zh-HK-HiuMaanNeural", "-30%", "-25Hz"),
        ("zh-CN-shaanxi-XiaoniNeural", "-26%", "-20Hz"),
    ],
}


async def generate() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for category, profiles in PROFILES.items():
        for index, (voice, rate, pitch) in enumerate(profiles, 1):
            target = OUTPUT / f"{category}-{index}.mp3"
            await edge_tts.Communicate(TEXT, voice, rate=rate, pitch=pitch).save(target)
            print(target.name)


if __name__ == "__main__":
    asyncio.run(generate())
