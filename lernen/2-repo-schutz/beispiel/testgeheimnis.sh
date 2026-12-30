#!/bin/sh
# Prints one line that looks like a GitHub access token. The token is random and
# opens nothing. It is put together at run time, so this file itself contains
# nothing a secret scanner would report.
prefix="ghp"
random=$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 36)
printf 'token = "%s_%s"\n' "$prefix" "$random"
