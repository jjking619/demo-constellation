"""Local Chinese speech recognition and synthesis."""
import io
import re
from pathlib import Path
import wave
import numpy as np
import sherpa_onnx as so

MODELS = Path.home() / ".local/share/demo-constellation/models"
ASR = MODELS / "sherpa-onnx-paraformer-zh-small-2024-03-09"
TTS = MODELS / "vits-melo-tts-zh_en"



def load():
    global recog, speaker
    recog = so.OfflineRecognizer.from_paraformer(
        paraformer=str(ASR / "model.int8.onnx"), tokens=str(ASR / "tokens.txt"),
        num_threads=3)
    voice = so.OfflineTtsVitsModelConfig(
        model=str(TTS / "model.onnx"), tokens=str(TTS / "tokens.txt"),
        lexicon=str(TTS / "lexicon.txt"))
    config = so.OfflineTtsConfig(
        model=so.OfflineTtsModelConfig(vits=voice, num_threads=3),
        rule_fsts=",".join(str(TTS / f) for f in ("phone.fst", "date.fst", "number.fst")))
    if not config.validate():
        raise RuntimeError("Check models in " + str(MODELS))
    speaker = so.OfflineTts(config)


def listen(raw):
    audio = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    if len(audio) < 3200 or np.max(np.abs(audio)) < 0.006:
        return ""
    stream = recog.create_stream()
    stream.accept_waveform(16000, audio)
    recog.decode_stream(stream)
    return stream.result.text.strip()


def speak(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("text"), str):
        raise ValueError()
    text = re.sub(r"[^一-鿿a-zA-Z0-9，。！？、,.!? ]", " ", payload["text"]).strip()
    if not 0 < len(text) <= 220 or not re.search("[一-鿿a-zA-Z0-9]", text):
        raise ValueError()
    speed = float(payload.get("speed", 1))
    if not 0.8 <= speed <= 1.2:
        raise ValueError()
    result = speaker.generate(text, sid=0, speed=speed)
    samples = np.clip(np.asarray(result.samples), -1, 1)
    if not samples.size:
        raise ValueError()
    output = io.BytesIO()
    with wave.open(output, "wb") as out:
        out.setparams((1, 2, result.sample_rate, 0, "NONE", ""))
        out.writeframes((samples * 32767).astype("<i2").tobytes())
    return output.getvalue()


