. ./defs.sh
j(){ n=$1 W=$2 H=$3; shift 3; ST=1 TH=2 DN=1 python3 bg.py $n.exr $W $H 72 $* $SUN 20; ST=3 TH=2 python3 shot.py ${n}p.exr $W $H 160 $* $SUN 20; }
(tall; export RV="((-1.45,1.95,-10,0,20,18),(1.25,2.85,-15,0,-15,-22))"; j T 1080 2340 $TALL) > t.log 2>&1 &
(wide; j L 2400 1200 $WIDE) > l.log 2>&1 &
wait; echo ALL >> l.log
