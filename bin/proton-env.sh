#!/bin/zsh

set -euo pipefail

local -a ENV=(
	PROTON_HUD=1

	PROTON_DXVK_LOWLATENCY=1
	PROTON_VKD3D_LOWLATENCY=1

	PROTON_USE_WOW64=1
	PROTON_ENABLE_WAYLAND=1
	DXVK_HDR=1

	PROTON_UPSCALER_UPGRADE=1
	PROTON_RADV=1

	# PROTON_UPSCALER_INFO=1

	# PROTON_XESS_UPGRADE=1
	# DXIL_SPIRV_CONFIG=wmma_rdna3_workaround

	# PROTON_FSR4_UPGRADE=1
	# PROTON_MLFG_UPGRADE=1
	# FSR4_WATERMARK=1

	# LSFGVK_PROFILE=Default
	PROTON_HUD=0

	MAKO_PROFILE=Default

	# PROTON_LOG=1
	# WINEDEBUG=+timestamp,+rawinput,+dinput,+key
	# PROTON_DISABLE_HIDRAW=0x3297/0x1969

)

if [[ -n "${STEAM_COMPAT_APP_ID:-}" ]]; then
	exec env "$ENV[@]" mangohud "$@"
	exit
fi

for e in "$(env | grep -i steam)"; do
	ENV+=("$e")
done

local -a RW_PATHS=(
	${(s.:.)${RW_PATHS:-}}
	$HOME/.local/share/proton
	$HOME/.local/share/umu
	$HOME/.config/MangoHud
	$HOME/.steam

	$HOME/.cache/mako-render
	$HOME/.config/mako-render
	$HOME/.cache/MAKO
)

exec env RW_PATHS="${(j,:,)RW_PATHS}" ENV="${(j.,.)ENV}" bwrapper mako-launch $@

# exec gamescope -W 2560 -H 1440 -w 2560 -h 1440 --force-grab-cursor --mangoapp --adaptive-sync -- "$@"
