#!/bin/zsh
# double-click to fly the test stretch; the first start takes up to a minute
echo "Razorfall is starting. This can take a minute. Close the game window to stop."
"${0:A:h}/Tools/rf.sh" play "$@"
