# The wake in the picture (physics round F2): how many pixels the wake changes, from the two shots
# tools/tests/wake-splash.js takes (wake-on, wake-off). With ?wake=0 the two differ only by the water's own motion
# between the shots. Usage: python3 tools/tests/wake-shots.py <shot base, e.g. /tmp/ws> [base for ?wake=0]
import sys
from PIL import Image, ImageChops
for base in sys.argv[1:]:
    a = Image.open(base + '-wake-on.png').convert('L'); b = Image.open(base + '-wake-off.png').convert('L')
    h = ImageChops.difference(a, b).histogram()
    print(base, 'pixels differing by more than 3/255:', sum(h[4:]), '  by more than 8/255:', sum(h[9:]))
