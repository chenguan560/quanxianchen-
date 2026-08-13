import json
import io

LANGS = {
    "zh-CN": {
        "header.library": "资料库",
        "header.newProject": "新建项目",
        "home.allProjects": "全部项目",
        "home.libraryTab": "资料库",
        "instructions.bom": "物料清单 (BOM)",
        "instructions.pinout": "引脚说明",
        "industrial.instructions.dimensioned": "带尺寸图纸",
        "circuitsim.noSimData": "该项目暂无电路仿真数据，请返回项目详情页生成电路仿真",
    },
    "en": {
        "header.library": "Library",
        "header.newProject": "New Project",
        "home.allProjects": "All Projects",
        "home.libraryTab": "Library",
        "instructions.bom": "Bill of Materials (BOM)",
        "instructions.pinout": "Pinout",
        "industrial.instructions.dimensioned": "Dimensioned Drawing",
        "circuitsim.noSimData": "No simulation data for this project yet. Return to the project details page to generate one.",
    },
    "en-US": {
        "header.library": "Library",
        "header.newProject": "New Project",
        "home.allProjects": "All Projects",
        "home.libraryTab": "Library",
        "instructions.bom": "Bill of Materials (BOM)",
        "instructions.pinout": "Pinout",
        "industrial.instructions.dimensioned": "Dimensioned Drawing",
        "circuitsim.noSimData": "No simulation data for this project yet. Return to the project details page to generate one.",
    },
    "ja": {
        "header.library": "ライブラリ",
        "header.newProject": "新規プロジェクト",
        "home.allProjects": "すべてのプロジェクト",
        "home.libraryTab": "ライブラリ",
        "instructions.bom": "部品表 (BOM)",
        "instructions.pinout": "ピン配置",
        "industrial.instructions.dimensioned": "寸法入り図面",
        "circuitsim.noSimData": "このプロジェクトにはまだ回路シミュレーションデータがありません。プロジェクト詳細ページに戻ってシミュレーションを生成してください。",
    },
    "ko": {
        "header.library": "라이브러리",
        "header.newProject": "새 프로젝트",
        "home.allProjects": "모든 프로젝트",
        "home.libraryTab": "라이브러리",
        "instructions.bom": "자재 명세서 (BOM)",
        "instructions.pinout": "핀 배치도",
        "industrial.instructions.dimensioned": "치수 기입 도면",
        "circuitsim.noSimData": "이 프로젝트에는 아직 회로 시뮬레이션 데이터가 없습니다. 프로젝트 상세 페이지로 돌아가 시뮬레이션을 생성하세요.",
    },
    "nl": {
        "header.library": "Bibliotheek",
        "header.newProject": "Nieuw project",
        "home.allProjects": "Alle projecten",
        "home.libraryTab": "Bibliotheek",
        "instructions.bom": "Stuklijst (BOM)",
        "instructions.pinout": "Pinout",
        "industrial.instructions.dimensioned": "Maatschets",
        "circuitsim.noSimData": "Er zijn nog geen circuit-simulatiedata voor dit project. Ga terug naar de projectdetailpagina om een simulatie te genereren.",
    },
}

BASE = "client/src/i18n/locales"

for lang, keys in LANGS.items():
    path = f"{BASE}/{lang}.json"
    with io.open(path, encoding="utf-8") as f:
        data = json.load(f)
    for dotted, value in keys.items():
        parts = dotted.split(".")
        node = data
        for p in parts[:-1]:
            node = node[p]
        node[parts[-1]] = value
    with io.open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{lang}: updated")
