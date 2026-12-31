#!/usr/bin/env python3
"""Builds the laptop shot simulator (one self-contained page): sim/template.html + detector.js + voice.js + sim/sounds.json."""
import json,os,re
H=os.path.dirname(os.path.abspath(__file__)); R=lambda *p: open(os.path.join(H,*p)).read()
s=R('template.html').replace('/*DETECTOR*/',R('..','detector.js')).replace('/*VOICE*/',R('..','voice.js')).replace('/*TIMING*/',R('timing.json')).replace('/*SOUNDS*/',R('sounds.json'))
open(os.path.join(H,'index.html'),'w').write(s); print(len(s))
