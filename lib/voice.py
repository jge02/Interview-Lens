"""Private stdin/stdout worker for local 16 kHz float PCM."""
import base64, sys, json
from pathlib import Path
root = Path.cwd() / ".local" / "asr"
sys.path.insert(0, str(root))
import numpy as np
import sherpa_onnx

engine = sherpa_onnx.OfflineRecognizer.from_sense_voice(
    model=str(root / "model.int8.onnx"), tokens=str(root / "tokens.txt"),
    num_threads=2, use_itn=True)
for line in sys.stdin.buffer:
    try:
        stream = engine.create_stream()
        samples = np.frombuffer(base64.b64decode(line), dtype="<f4")
        if samples.size:
            stream.accept_waveform(16000, samples)
            engine.decode_stream(stream)
        print(json.dumps(stream.result.text if samples.size else ""), flush=True)
    except Exception:
        print("null", flush=True)
