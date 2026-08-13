# -*- coding: utf-8 -*-
"""审计 circuitsim i18n：代码引用 vs 6 语言文件，输出缺失键与冗余键。

用法: python scripts/audit_circuitsim_i18n.py
"""

import json
import io
import re
import glob
import sys

sys.stdout.reconfigure(encoding="utf-8")

LANGS = ["zh-CN", "en", "en-US", "ja", "ko", "nl"]
BASE = "client/src/i18n/locales"

# 1. 收集代码引用（静态字符串 + 动态模板键）
static_refs = set()
dynamic_refs = []
for f in glob.glob("client/src/**/*.ts*", recursive=True):
    src = io.open(f, encoding="utf-8").read()
    for m in re.findall(r"['\"]circuitsim\.[a-zA-Z][a-zA-Z0-9_.]*['\"]", src):
        static_refs.add(m.strip("'\""))
    for m in re.findall(r"`circuitsim\.[a-zA-Z0-9_.${}]*`", src):
        dynamic_refs.append(m.strip("`"))

# 2. 动态模板键: circuitsim.info.difficulty_${x} 的实际键由运行时变量拼出，
#    审计只校验"该前缀下存在至少一个变体键"。
dyn_prefixes = set()
for d in dynamic_refs:
    dyn_prefixes.add(d.split("${")[0])
print("动态模板键:", sorted(dynamic_refs))
print("需存在变体的前缀:", sorted(dyn_prefixes))


def exists(cs, path):
    node = cs
    for p in path.split(".")[1:]:
        if isinstance(node, dict) and p in node:
            node = node[p]
        else:
            return False
    return True


def leaves(d):
    return sum(1 if not isinstance(v, dict) else leaves(v) for v in d.values())


def all_keys(node, prefix):
    for k, v in node.items():
        p = f"{prefix}.{k}"
        if isinstance(v, dict):
            yield from all_keys(v, p)
        else:
            yield f"circuitsim{p}"


# 3. 逐语言检查缺失
for lang in LANGS:
    data = json.load(io.open(f"{BASE}/{lang}.json", encoding="utf-8"))
    cs = data["circuitsim"]
    keys = list(all_keys(cs, ""))
    missing = [r for r in sorted(static_refs) if not exists(cs, r)]
    missing += [
        p for p in sorted(dyn_prefixes) if not any(k.startswith(p) for k in keys)
    ]
    print(
        f"[{lang}] 缺失 {len(missing)} 个: {missing if missing else '无'}  leaves={leaves(cs)}"
    )

# 4. zh-CN 冗余键（代码未引用）
code_keys = set(static_refs)
data = json.load(io.open(f"{BASE}/zh-CN.json", encoding="utf-8"))
cs = data["circuitsim"]
redundant = [
    k
    for k in all_keys(cs, "")
    if k not in code_keys and not any(k.startswith(p) for p in dyn_prefixes)
]
print("JSON 冗余键(代码未引用):", sorted(redundant))
