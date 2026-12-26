# The voice's own files

These are Phonon, a small open text-to-speech model made by [Gradium](https://huggingface.co/gradium), and six of
the voices published for it. They are used here exactly as they were published, under the Apache License 2.0, whose
text is in [`LICENSE`](LICENSE). HOMEBASE changed nothing in them. (`tests/server/voice.test.ts` checks every file
against the list below.)

`server/voice/maker.ts` reads them; nothing is downloaded while HOMEBASE runs. The program that runs the model is
the npm package `phonon-tts` (MIT or Apache-2.0), which carries the notices of what it is built from.

| File | What it is | SHA-256 |
| --- | --- | --- |
| `model.q8.gguf` | [Phonon 31M, English](https://huggingface.co/gradium/phonon-31m-en), in 8 bits | `a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae` |
| `config.json` | the same | `b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85` |
| `tokenizer.json` | the same | `691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936` |
| `voices/harper.safetensors` | Harper (`4SZHfMpw-p46Ywgs`), from [the voice catalogue](https://huggingface.co/gradium/phonon-voices) | `6b3da6e2d796a20c51af892c482bd6509fb88267a221aff83c870843dee2a123` |
| `voices/hadley.safetensors` | Hadley (`bXwrkHhURL1VFJdG`) | `a879938aa9a2df0a8220bdadef88137929f71e887bd91e7db205bd5fa11661d2` |
| `voices/juniper.safetensors` | Juniper (`NIWIOv5vTi5eRMj8`) | `444378eb06b7c492b86e8fc7d13e4db1a3c0cf3e68891a960bf6f0a41a13ef35` |
| `voices/tilly.safetensors` | Tilly (`4rdlkbxRv4m3UQTW`) | `1825368996affd46d115dc77a8e3b0b07dbc375e86109f8e3db44897d842c079` |
| `voices/teddy.safetensors` | Teddy (`Zn7g6NxLqXlJb7Qi`) | `baea0ea9506f3237a5ebfc61afb7c72dbd189c5603b199ef42fbb00dbda379e0` |
| `voices/godmother.safetensors` | Fairy Godmother (`QXNr0SvkukLB4wPq`) | `f390c09f5e279c0f2171995a534b92f5ca5c83443906879da68fc27445f89d89` |

The catalogue says of all its voices that they were made "with Voice Design. None is a recording of a real person."
Its makers ask that people be told a voice is a computer's where that matters: the page where a parent chooses one
says so.

**Only these.** The other Phonon models, for other languages and at other sizes, are published for non-commercial
use only. They are not used here and should not be added without reading their terms.
