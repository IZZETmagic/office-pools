#!/bin/zsh
# usage: check.sh file.wav  -> integrated loudness, true peak, momentary loudness every 0.2 s
f=$1
ffmpeg -nostats -v verbose -i $f -af ebur128=peak=true:framelog=verbose -f null - 2>&1 | awk '
/Parsed_ebur128.*t:/{ match($0,/t: *[0-9.]+/); t=substr($0,RSTART+3,RLENGTH-3)+0; match($0,/M: *[-0-9.]+/); m=substr($0,RSTART+3,RLENGTH-3);
  k=int(t*5+0.001); if(!(k in seen)){seen[k]=1; out=out sprintf("%.1f:%s ", t, int(m))} }
/I:/{I=$0} /Peak:/{P=$0}
END{print out; print "Integrated", I; print "TruePeak", P}'
