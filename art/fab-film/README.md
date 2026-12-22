# Fab film

A 32-second looping film of a toy-style chip factory, modelled and rendered in code with Blender
(the `bpy` package from PyPI, Cycles on the CPU). It is not wired into the site.

```
python3 -m venv venv && venv/bin/pip install bpy pillow
venv/bin/python film.py check                 # distances between people, foot sliding, the loop's join
venv/bin/python film.py still out 2 19.7      # single moments, in seconds
venv/bin/python film.py frames out            # all 768 frames; resumes where it stopped
venv/bin/python post.py out film.mp4 20       # camera shake and encoding
```

About 13 seconds a frame on four cores.

| File | What is in it |
| --- | --- |
| `people.py` | The figures: proportions, suits, faces, and how they are posed |
| `factory.py` | The hall, tools, big machine, gallery, palette (`C`) and lights |
| `choreo.py` | Who does what and when, the robots, the quake (`QUAKE`, in seconds) |
| `film.py` | Camera, picture size, and `GRADE` |
| `post.py` | Camera shake, encoding, and an optional grading LUT |

**Grading.** The film is rendered neutral. `GRADE` in `film.py` sets exposure and gamma before
rendering. To grade finished frames without rendering again, run `LUT=look.cube python post.py …`.

**Hidden in it.** An older man with white hair, glasses and a red tie watches from the balcony on the
right with his tea. The engineer with blue glasses, black curls and mustard armbands is behind the
inspection table.

## Style stills

`stills.py OUT a|b|c [width] [samples]` renders one frame of the same moment in one of three
simpler styles: `a` soft clay, `b` flat cut-out, `c` thin line. Colours, fog and blur for each
are in `STYLES` at the top; the shared camera is `CAM`.

`soft.py OUT 1|2|3 [width] [samples]` is the next round: rounded, pale, with faces that show
emotion. `LOOKS` holds the colours, the eye type and whether hoods are up; `person()` takes the
pose, build, hair and mood; `face()` draws the eyes, brows and mouth.

`flat.py OUT paper|ink|print [scale]` is the flat, drawn round: one wide scene in three unrelated
styles. The scene lists at the top say who and what is where; each class is one way of drawing it.
Needs `skia-python` (not Blender).

`wide.py OUT [scale]` is the chosen look, ink and wash, as a wide scene (2.39 to 1): sharp people
in front, a blurred background of outlines, and two tints of one drawing. `TINTS`, `BLUR` and
`FADE` at the top are the places to grade it.

## Style guide

The chosen style, its guide and the drawing kit now live in the private repository `mantena-research`, in `animation-style/`. Start new scenes there, not from the scripts in this folder.
