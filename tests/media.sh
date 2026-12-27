#!/bin/sh
# Generated test media: the picture flashes white and a tone sounds during the first 0.1 s of every second.
cd "$1" || exit 1
ffmpeg -v error -y -f lavfi -i "testsrc2=s=1280x720:r=30:d=6" -f lavfi -i "aevalsrc='0.6*sin(2*PI*880*t)*lt(mod(t,1),0.1)':s=44100:d=6" -vf "drawbox=t=fill:c=white:enable='lt(mod(t,1),0.099)'" -c:v libx264 -pix_fmt yuv420p -g 30 -c:a aac -shortest flash.mp4
ffmpeg -v error -y -f lavfi -i "sine=f=330:d=8:r=48000" -ac 2 music.wav
ffmpeg -v error -y -f lavfi -i "color=c=0x3377cc:s=640x360,format=rgb24" -frames:v 1 card.png
