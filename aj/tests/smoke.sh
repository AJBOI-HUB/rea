#!/usr/bin/env bash
set -eu
adb install -r aj/AJ_INTERNET_INTELLIGENCE.apk
adb shell am start -W -n ng.aj.internet/.Main
python3 - <<'PY'
import subprocess as sp, re, xml.etree.ElementTree as ET

def find(text):
    sp.check_call(['adb','shell','uiautomator','dump','/sdcard/aj.xml'])
    root = ET.fromstring(sp.check_output(['adb','exec-out','cat','/sdcard/aj.xml']))
    return next(n for n in root.iter('node') if text in n.get('text',''))

find('Network overview')
for tab, check in [('Discover','PUBLIC WI-FI'), ('Data Saver','WI-FI + MOBILE'), ('Intelligence','Provider comparison'), ('Settings','PREFERENCES'), ('Home','Network overview')]:
    x,y,r,b=map(int,re.findall(r'\d+',find(tab).get('bounds')))
    sp.check_call(['adb','shell','input','tap',str((x+r)//2),str((y+b)//2)])
    find(check)
PY
