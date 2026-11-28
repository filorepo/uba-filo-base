#!/bin/bash
# Takes an already fetched source checkout and a public destination URL.
set -euo pipefail
source=$1
name=$2
destination=$3
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
python3 "$(dirname "$0")/export-public.py" "$source" "$name" "$dir/projection"
git init -q -b main "$dir/public"
git -C "$dir/public" remote add origin "$destination"
refs=$(git -C "$dir/public" ls-remote --heads origin)
if [ -n "$refs" ]; then
  [[ "$refs" != *$'\n'* && "$refs" == *$'\trefs/heads/main' ]] ||
    { echo "El destino contiene ramas inesperadas; no se reemplaza." >&2; exit 1; }
  git -C "$dir/public" fetch --no-tags --depth=1 origin main
  git -C "$dir/public" reset -q --hard FETCH_HEAD
  last_message=$(git -C "$dir/public" log -1 --format=%s)
  [ "$last_message" = 'Actualizar catálogo público de FILOstudio' ] ||
    { echo "El destino no tiene un commit del exportador; no se reemplaza." >&2; exit 1; }
fi
git -C "$dir/public" rm -qrf --ignore-unmatch -- .
cp -R "$dir/projection/." "$dir/public/"
git -C "$dir/public" add --all
if git -C "$dir/public" diff --cached --quiet; then
  echo "El catálogo público ya está al día"
  exit 0
fi
git -C "$dir/public" -c user.name='FILOstudio Publicación' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit -qm 'Actualizar catálogo público de FILOstudio'
git -C "$dir/public" push origin HEAD:refs/heads/main
