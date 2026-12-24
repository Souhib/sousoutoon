#!/usr/bin/env bash
# Lancé par unite.sh À L'INTÉRIEUR du bac à sable du service.
set -uo pipefail
: "${sdr:?}" "${hdr:?}"
rates=0
bien() { echo "bien  $1"; }
rate() { echo "RATÉ  $1"; rates=1; }
dit() { if "${@:2}" >/dev/null 2>&1; then bien "$1"; else rate "$1"; fi; }
non() { if "${@:2}" >/dev/null 2>&1; then rate "$1"; else bien "$1"; fi; }
D=$SOUSOUTOON_CACHE/flux/essai
mkdir -p "$D" "$SOUSOUTOON_CACHE/prep"
ff=(nice -n 10 ffmpeg -hide_banner -loglevel error -nostdin -y)
passe=(-f hls -hls_list_size 0 -hls_flags temp_file)
vaapi=(-hwaccel vaapi -hwaccel_device /dev/dri/renderD128 -hwaccel_output_format vaapi)

if [[ "${1:-}" == arret || "${1:-}" == trap ]]; then
    "${ff[@]}" -readrate 1 -ss 600 -i "$sdr" -map 0:V -c copy -f null - &
    "${ff[@]}" -readrate 1 -ss 900 -i "$sdr" -map 0:V -c copy -f null - &
    sleep 2; kill -STOP $!
    if [[ "$1" == trap ]]; then sleep 3; exit 101; fi
    wait
fi

echo "== Ce que le service voit"
mnt=$(cd /mnt && echo *)
echo "      /mnt : $mnt"
dit "rien d'autre que notre montage dans /mnt (vu par les seuls noms, sans y toucher)" test "$mnt" = nas-antenne
if [[ "$mnt" != nas-antenne ]]; then exit 1; fi
dit "film lisible par /mnt/nas-antenne" head -c 1000 "$sdr"
non "NAS en lecture seule" touch /mnt/nas-antenne/essai
echo "      dossier personnel : $(find "/home/$USER" -mindepth 1 -maxdepth 1 -printf '%f ')"
for f in .ssh .config .docker .bash_history; do non "$f du dossier personnel invisible" test -e "/home/$USER/$f"; done
non "sauvegardes fermées" ls "${0%/current/*}/shared/sauvegardes"
non "prise de docker fermée" test -r /run/docker.sock
non "release en lecture seule" touch "${0%/*}/essai"
non "/etc en lecture seule" touch /etc/sousoutoon-essai
dit "cache inscriptible, 0700" test "$(stat -c %a "$SOUSOUTOON_CACHE")" = 700
dit "clé Jellyfin par LoadCredential" test -s "$SOUSOUTOON_CLE_JELLYFIN"
dit "mot de passe de la base par LoadCredential" test -s "$SOUSOUTOON_BD_MDP"
dit "variables du fichier de réglages" test "$SOUSOUTOON_ADMIN" = essai
echo "      /dev : $(cd /dev && echo *) ; /dev/dri : $(cd /dev/dri && echo *)"
dit "prise de tailscaled : whois répond" curl -s -m 3 --unix-socket "$SOUSOUTOON_TAILSCALED" "http://local-tailscaled.sock/localapi/v0/whois?addr=127.0.0.1:0"
dit "Jellyfin joignable" curl -fs -m 3 "$SOUSOUTOON_JELLYFIN/health"
if [[ -n "$SOUSOUTOON_SALLES" ]]; then dit "service de jeu joignable" curl -fs -m 3 "$SOUSOUTOON_SALLES"; fi
non "rien d'autre que la boucle locale" curl -s -m 3 http://1.1.1.1/
groupe=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
# Les autres processus du même compte ont le dossier personnel entier derrière
# /proc/<pid>/root, et leurs clés dans /proc/<pid>/environ.
etrangers() { find /proc -maxdepth 1 -name '[0-9]*' -printf '%f\n' | grep -vxFf "$groupe/cgroup.procs"; }
# shellcheck disable=SC2329  # appelée par « non »
fuite() {
    local p
    for p in $(etrangers); do
        if [[ -e /proc/$p/root/home/$USER/.config ]] || head -c 1 "/proc/$p/environ"; then return 0; fi
    done
    return 1
}
echo "      processus visibles hors du service : $(etrangers | wc -l)"
non "aucun détour par /proc/<pid> d'un autre processus du compte" fuite

mesure() { # <nom> <fichier témoin> <commande…>
    local nom=$1 temoin=$2 t0=$EPOCHREALTIME premier='' code max=0 fils=0 n rss
    shift 2
    "$@" 2>"$D/erreurs" &
    local pid=$!
    while kill -0 $pid 2>/dev/null; do
        if [[ -z "$premier" && -s "$temoin" ]]; then premier=$(bc <<<"$EPOCHREALTIME - $t0"); fi
        rss=$(awk '/^Rss/{print $2}' "/proc/$pid/smaps_rollup" 2>/dev/null) || rss=0
        n=$(find "/proc/$pid/task" -mindepth 1 -maxdepth 1 2>/dev/null | wc -l)
        if ((${rss:-0} > max)); then max=$rss; fi
        if ((n > fils)); then fils=$n; fi
        sleep 0.1
    done
    wait $pid; code=$?
    local verdict=rate
    if ((code == 0)) && [[ -s "$temoin" ]]; then verdict=bien; fi
    $verdict "$nom : ${premier:+premier fichier en $premier s, }fini en $(bc <<<"$EPOCHREALTIME - $t0") s, $((max / 1024)) Mio, $fils fils, code $code"
    head -n 5 "$D/erreurs"
}
echo "== ffmpeg, sous nice $(nice -n 10 nice) (« nice » autorisé par le filtre d'appels)"
mesure "copie fMP4" "$D/0.mp4" "${ff[@]}" -ss 600 -noaccurate_seek -i "$sdr" -t 60 -map 0:V -c:v copy -map 0:a:0 -c:a aac -ac 2 -b:a 192k -sn -dn "${passe[@]}" \
    -hls_time 1 -hls_segment_type fmp4 -hls_fmp4_init_filename init.mp4 -hls_segment_filename "$D/%d.mp4" "$D/copie.m3u8"
mesure "h264_vaapi 1080p" "$D/0.ts" "${ff[@]}" "${vaapi[@]}" -ss 600 -i "$sdr" -t 60 -map 0:V \
    -vf 'scale_vaapi=w=1920:h=-2:format=nv12' -c:v h264_vaapi -b:v 6M -maxrate 6M -bufsize 12M -map 0:a:0 -c:a aac -ac 2 -sn -dn "${passe[@]}" \
    -hls_time 3 -hls_segment_type mpegts -hls_segment_filename "$D/%d.ts" "$D/repli.m3u8"
mesure "HDR 4K vers SDR, libplacebo" "$D/h0.ts" "${ff[@]}" -init_hw_device drm=dr:/dev/dri/renderD128 -init_hw_device vaapi=va@dr -init_hw_device vulkan=vk@dr \
    -hwaccel vaapi -hwaccel_device va -hwaccel_output_format vaapi -filter_hw_device vk -ss 600 -i "$hdr" -t 40 -map 0:V \
    -vf 'hwmap=derive_device=vulkan,libplacebo=w=1920:h=1080:format=yuv420p:tonemapping=bt.2390:color_primaries=bt709:color_trc=bt709:colorspace=bt709:peak_detect=0,hwdownload,format=yuv420p,format=nv12,hwupload=derive_device=vaapi' \
    -c:v h264_vaapi -b:v 6M -maxrate 6M -bufsize 12M -map 0:a:0 -c:a aac -ac 2 -sn -dn "${passe[@]}" -hls_time 3 -hls_segment_type mpegts -hls_segment_filename "$D/h%d.ts" "$D/hdr.m3u8"
mesure "décodage logiciel 10 bits, envoi à la carte" "$D/l0.ts" "${ff[@]}" -vaapi_device /dev/dri/renderD128 -ss 600 -i "$hdr" -t 20 -map 0:V \
    -vf 'scale=1920:-2,setsar=1,format=nv12,hwupload' -c:v h264_vaapi -b:v 6M -an -sn -dn "${passe[@]}" -hls_time 3 -hls_segment_type mpegts -hls_segment_filename "$D/l%d.ts" "$D/logiciel.m3u8"
mesure "sous-titres en WebVTT" "$SOUSOUTOON_CACHE/prep/st-0.vtt" "${ff[@]}" -i "$sdr" -t 300 -map 0:s:1 -c:s webvtt "$SOUSOUTOON_CACHE/prep/st-0.vtt"
mesure "image fixe webp" "$D/fixe.webp" "${ff[@]}" -ss 1200 -i "$sdr" -frames:v 1 -vf scale=640:-2 -c:v libwebp -quality 75 "$D/fixe.webp"
echo "      premier repli : $(ffprobe -v error -show_entries stream=codec_name,width,height -of csv=p=0 "$D/0.ts" | tr '\n' ' ') ; HDR : $(ffprobe -v error -select_streams v -show_entries stream=codec_name,width,height,color_transfer -of csv=p=0 "$D/h0.ts" | tr '\n' ' ')"
# Une conversion HDR ratée rend une image noire avec un code 0.
lumiere() { ffmpeg -v error -i "$1" -vf signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=- -frames:v 1 -f null - 2>/dev/null | sed -n 's/.*YAVG=\([0-9]*\).*/\1/p' | tail -n 1; }
echo "      lumière moyenne : repli $(lumiere "$D/3.ts"), HDR $(lumiere "$D/h3.ts")"
dit "l'image HDR n'est pas noire" test "$(lumiere "$D/h3.ts")" -gt 17
echo "      sous-titres : $(grep -c -- '-->' "$SOUSOUTOON_CACHE/prep/st-0.vtt") répliques ; webp : $(stat -c %s "$D/fixe.webp") octets"
echo "      groupe entier : pic $(($(cat "$groupe/memory.peak") / 1048576)) Mio (cache disque compris), $(cat "$groupe/pids.peak") fils"
grep -E '^(anon|file|kernel|shmem) ' "$groupe/memory.stat" | tr '\n' ' '; echo
exit $rates
