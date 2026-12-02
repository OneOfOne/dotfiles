#!/bin/sh
export PROTON_DXVK_LOWLATENCY=1
export PROTON_VKD3D_LOWLATENCY=1

export PROTON_USE_WOW64=1
export PROTON_ENABLE_WAYLAND=1
export DXVK_HDR=1

export PROTON_UPSCALER_UPGRADE=1
export PROTON_RADV=1

# export PROTON_UPSCALER_INFO=1

# export PROTON_XESS_UPGRADE=1
# export DXIL_SPIRV_CONFIG=wmma_rdna3_workaround

# export PROTON_FSR4_UPGRADE=1
# export PROTON_MLFG_UPGRADE=1
# export FSR4_WATERMARK=1

# export LSFGVK_PROFILE=Default
export PROTON_HUD=0

# export PROTON_LOG=1
# export WINEDEBUG=+timestamp,+rawinput,+dinput,+key
# export PROTON_DISABLE_HIDRAW=0x3297/0x1969

exec mangohud "$@"
# exec gamescope -W 2560 -H 1440 -w 2560 -h 1440 --force-grab-cursor --mangoapp --adaptive-sync -- "$@"
