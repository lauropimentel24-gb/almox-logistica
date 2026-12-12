# junta vídeo mudo + áudio, normaliza em -14 LUFS (padrão de redes sociais)
for a in "$@"; do
  ffmpeg -loglevel error -y -i $a.mp4 -i $a-audio.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -af loudnorm=I=-14:TP=-1.5:LRA=11 -shortest -movflags +faststart almox-ad-$a-1080x1920.mp4 && echo ok $a
done
