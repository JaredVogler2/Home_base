"""Hears what a recording says, for record.ts: a WAV file's path on each line in, the words on a line out.

Nobody has to be believed about what a voice said when it can be played to something that has not been told.
The recogniser runs here, on this computer; nothing is sent anywhere.
"""

import json
import os
import sys
import wave

import numpy as np
from faster_whisper import WhisperModel

# A folder with the model in it, or a name to fetch it by the first time.
listener = WhisperModel(
    os.environ.get('VOICE_LISTENER', 'small.en'), device='cpu', compute_type='int8', cpu_threads=1
)


def samples_of(path):
    """The recogniser takes 16,000 samples a second, one channel."""
    with wave.open(path) as sound:
        assert (sound.getframerate(), sound.getnchannels(), sound.getsampwidth()) == (16000, 1, 2)
        return np.frombuffer(sound.readframes(sound.getnframes()), dtype=np.int16).astype(np.float32) / 32768


for line in sys.stdin:
    segments, _ = listener.transcribe(
        samples_of(line.strip()),
        language='en',
        beam_size=3,
        condition_on_previous_text=False,
        without_timestamps=True,
    )
    print(json.dumps(' '.join(segment.text.strip() for segment in segments)), flush=True)
