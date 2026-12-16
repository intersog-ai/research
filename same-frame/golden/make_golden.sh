#!/bin/sh
# Rebuilds every golden run from the oracle. Output: golden/<id>.jsonl.gz
cd "$(dirname "$0")/.."
while read id mode a b c; do
  case $mode in
    load) ./oracle/oracle load cities/$a $b $c ;;
    gen) ./oracle/oracle gen $a $b ;;
    genbuild) ./oracle/oracle gen $a $b golden/build7.txt ;;
    dis_load) DISASTERS=1 ./oracle/oracle load cities/$a $b $c ;;
    anim_dis_load) ANIM=1 DISASTERS=1 ./oracle/oracle load cities/$a $b $c ;;
    dis_genfuzz*) n=${mode#dis_genfuzz}; DISASTERS=1 ./oracle/oracle gen $a $b golden/fuzz$n.txt ;;
    dis_loadfuzz*) n=${mode#dis_loadfuzz}; DISASTERS=1 ./oracle/oracle load cities/$a $b $c golden/fuzz$n.txt ;;
    anim_dis_loadfuzz*) n=${mode#anim_dis_loadfuzz}; ANIM=1 DISASTERS=1 ./oracle/oracle load cities/$a $b $c golden/fuzz$n.txt ;;
    scen) RESDIR=res ./oracle/oracle scen $a $b $c ;;
    dis_genbuild) DISASTERS=1 ./oracle/oracle gen $a $b golden/build7.txt ;;
  esac | gzip -9n > golden/$id.jsonl.gz
  echo "$id $(zcat golden/$id.jsonl.gz | md5sum | cut -c1-32) $(zcat golden/$id.jsonl.gz | wc -l)"
done < golden/runs.txt
