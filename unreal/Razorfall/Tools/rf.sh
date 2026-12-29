#!/bin/zsh
# ./Tools/rf.sh land | fetch | build | assets [parts...] | shots 900,1800,3000 [args] | play
P="${0:A:h:h}"; UE="/Users/Shared/Epic Games/UE_5.9/Engine"; ED="$UE/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"; C=$1; shift; mkdir -p "$P/Saved"
case $C in
land) /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P "$P/Tools/land.py" 2>&1 | grep -E "^land|Error|error" ;;
fetch) python3 "$P/Tools/fetch.py" ;;
build) "$UE/Build/BatchFiles/Mac/Build.sh" RazorfallEditor Mac Development -project="$P/Razorfall.uproject" -waitmutex -NoHotReload -MaxParallelActions=4 2>&1 | grep -E "error:|Error:|Result|note:.*declared" | sed 's|.*/Source/||' | sort -u | head -30 ;;
assets) RF_PARTS="$*" "$ED" "$P/Razorfall.uproject" -run=pythonscript "-script=$P/Tools/build_assets.py" -AllowCommandletRendering "-ini:Engine:[/Script/Engine.RendererSettings]:r.GenerateMeshDistanceFields=False" -unattended -nosplash -nosound -stdout "-abslog=$P/Saved/assets_$1.log" > /dev/null 2>&1; grep -E "RF |Error:|Traceback|Fatal" "$P/Saved/assets_$1.log" | cut -c1-260 | tail -40 ;;
shots) S=$1; [[ $# -gt 0 ]] && shift; mkdir -p "$P/Saved/Shots"; rm -f "$P/Saved/Shots/"s*.png; "$ED" "$P/Razorfall.uproject" -game -windowed -ResX=1280 -ResY=720 -nosound -unattended -nosplash -RFBot -RFShots=$S "-RFDir=$P/Saved/Shots" "-abslog=$P/Saved/shots.log" "$@" > /dev/null 2>&1; grep -E "RF |Error:|Fatal|Assert" "$P/Saved/shots.log" | cut -c1-240 | tail -25 ;;
play) "$ED" "$P/Razorfall.uproject" -game -windowed -ResX=1920 -ResY=1080 "-abslog=$P/Saved/play.log" > /dev/null 2>&1 ;;
esac
