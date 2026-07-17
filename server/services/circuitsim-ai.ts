// ============================================================
// CircuitSim AI 生成 & 对话 & 修改服务
// 模式：有 AI Key → AI 生成；无 AI Key → Demo 回退
// 配置复用 ai.ts 的 settings.json / .env 读取逻辑
// ============================================================

import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  CircuitSimProject,
  CircuitSimInfo,
  CircuitSchematic,
  SchematicNode,
  SchematicWire,
  SimComponent,
  SimAnalysis,
} from '../../shared/circuitsim-types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SETTINGS_PATH = path.resolve(__dirname, '../data/settings.json');

// ===== 配置读取（复用 ai.ts 一致的逻辑） =====

const DEFAULT_BASE_URL = 'https://api.deepseek.com/v1';
const DEFAULT_MODEL = 'deepseek-chat';
const PLACEHOLDER = 'YOUR_OPENAI_API_KEY';

interface RuntimeConfig {
  apiKey: string;
  baseURL: string;
  model: string;
  maxTokens: number;
  temperature: number;
}

function getRuntimeConfig(): RuntimeConfig {
  const defaults: RuntimeConfig = {
    apiKey: '',
    baseURL: DEFAULT_BASE_URL,
    model: DEFAULT_MODEL,
    maxTokens: 4000,
    temperature: 0.3,
  };

  // 1️⃣ 优先从 settings.json 读取
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = fs.readFileSync(SETTINGS_PATH, 'utf-8');
      const s = JSON.parse(raw);
      const key = s.openaiApiKey || '';
      if (key && key !== PLACEHOLDER) {
        return {
          apiKey: key,
          baseURL: s.openaiBaseUrl || defaults.baseURL,
          model: s.openaiModel || defaults.model,
          maxTokens: s.openaiMaxTokens || defaults.maxTokens,
          temperature: s.openaiTemperature ?? defaults.temperature,
        };
      }
    }
  } catch {
    // settings.json 不存在或损坏 → 继续回退
  }

  // 2️⃣ 回退到 .env / process.env
  const envKey = process.env.OPENAI_API_KEY || '';
  if (envKey && envKey !== PLACEHOLDER) {
    return {
      apiKey: envKey,
      baseURL: process.env.OPENAI_BASE_URL || defaults.baseURL,
      model: process.env.OPENAI_MODEL || defaults.model,
      maxTokens: defaults.maxTokens,
      temperature: defaults.temperature,
    };
  }

  // 3️⃣ 无有效配置 → 返回空 key（触发 demo 模式）
  return defaults;
}

function createClient(config: RuntimeConfig): OpenAI | null {
  if (!config.apiKey) return null;
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
  });
}

// ===== System Prompt — 电路仿真专用 =====

const CIRCUITSIM_SYSTEM_PROMPT = `You are HardwareForge CircuitSim, an AI that generates detailed electronic circuit simulation projects.

Given a user's circuit description, generate a complete circuit simulation specification as JSON.
The JSON must follow this exact structure:

{
  "info": {
    "summary": "Brief summary of the circuit",
    "circuitType": "amplifier|filter|oscillator|power|digital|mixed-signal|other",
    "difficulty": "beginner|intermediate|advanced",
    "estimatedTime": "45 minutes",
    "tags": ["opamp", "amplifier", "analog"]
  },
  "schematic": {
    "nodes": [
      {
        "id": "u1",
        "name": "LM741",
        "type": "opamp",
        "value": "LM741CN",
        "package": "DIP-8",
        "x": 220,
        "y": 160,
        "rotation": 0,
        "pins": [
          { "id": "pin2", "label": "IN-", "x": 0, "y": 10 },
          { "id": "pin3", "label": "IN+", "x": 0, "y": 50 },
          { "id": "pin6", "label": "OUT", "x": 60, "y": 30 }
        ],
        "metadata": { "manufacturer": "Texas Instruments" }
      },
      {
        "id": "r1",
        "name": "R1",
        "type": "resistor",
        "value": "10kΩ",
        "package": "0805",
        "x": 160,
        "y": 120,
        "rotation": 0,
        "pins": [
          { "id": "p1", "label": "1", "x": 0, "y": 0 },
          { "id": "p2", "label": "2", "x": 40, "y": 0 }
        ],
        "metadata": { "tolerance": "1%" }
      }
    ],
    "wires": [
      { "id": "w1", "from": "vcc:p1", "to": "u1:pin7", "color": "#d32f2f", "netName": "VCC" },
      { "id": "w2", "from": "gnd:p1", "to": "u1:pin4", "color": "#424242", "netName": "GND" },
      { "id": "w3", "from": "u1:pin6", "to": "rl:p1", "color": "#1565c0", "netName": "VOUT" }
    ]
  },
  "components": [
    {
      "id": "c_ic1",
      "name": "LM741CN",
      "type": "opamp",
      "value": "LM741CN",
      "quantity": 1,
      "package": "DIP-8",
      "datasheet": "https://www.ti.com/lit/ds/symlink/lm741.pdf",
      "description": "通用运算放大器",
      "price": 0.85
    },
    {
      "id": "c_r1",
      "name": "R1",
      "type": "resistor",
      "value": "10kΩ",
      "quantity": 1,
      "package": "0805",
      "description": "反馈电阻 10kΩ ±1%",
      "price": 0.10
    }
  ],
  "analysis": [
    {
      "id": "a1",
      "type": "dc",
      "label": "DC 工作点分析",
      "description": "静态工作点计算",
      "probes": ["u1:pin6", "u1:pin2"],
      "parameters": { "temp": 27, "method": "Newton" },
      "data": [
        { "x": [0], "y": [0.012], "label": "V(u1:pin6)", "unit": "V", "color": "#1565c0" }
      ],
      "conclusion": "运放输入端虚短成立，输出端偏置正常，处于线性放大区。"
    },
    {
      "id": "a2",
      "type": "ac",
      "label": "AC 频率响应",
      "description": "扫描频率从 10Hz 到 1MHz",
      "probes": ["u1:pin6"],
      "parameters": { "startFreq": 10, "endFreq": 1000000, "pointsPerDecade": 100, "type": "decade" },
      "data": [
        { "x": [10, 100, 1000, 10000, 100000, 1000000], "y": [20.82, 20.85, 20.88, 20.75, 19.20, 10.50], "label": "Gain", "unit": "dB", "color": "#1565c0" }
      ],
      "conclusion": "中频增益约 20.85dB，-3dB 带宽约 350kHz。"
    },
    {
      "id": "a3",
      "type": "transient",
      "label": "瞬态响应",
      "description": "1kHz 正弦波输入，观察输出波形",
      "probes": ["u1:pin6"],
      "parameters": { "tStart": 0, "tStop": 0.005, "step": 1e-6 },
      "data": [
        { "x": [0, 0.00025, 0.0005, 0.00075, 0.001], "y": [0, 5.2, 10.8, 5.2, 0], "label": "Vout", "unit": "V", "color": "#d32f2f" }
      ],
      "conclusion": "输出为正弦波，无可见失真。"
    }
  ],
  "netlist": "* SPICE netlist for the circuit\nVCC 1 0 DC 12\n..."
}

Rules:
- Generate REALISTIC component values, pin configurations, and analysis data appropriate for the circuit topology described by the user.
- All node IDs must be unique within the schematic.
- Wire references (from/to) must use format "nodeId:pinId" and reference valid node+pin combinations.
- Component IDs in the "components" array should be prefixed with "c_" to avoid confusion with schematic node IDs.
- Analysis data should be technically plausible for the given circuit type.
- The netlist must be a valid SPICE-like netlist string.
- Use the user's language for descriptions/summaries (detect from prompt).
- Generate 2-4 analysis types appropriate for the circuit (dc, ac, transient, noise, sweep).
- For "transient" analysis, provide at least 5 data points showing the waveform.
- For "ac" analysis, provide frequency sweep data with at least 6 data points.
- Include both the JSON output and a brief text explanation before it.`;

const CHAT_SYSTEM_PROMPT = `You are HardwareForge CircuitSim Assistant, an expert electronic engineer helping users understand and improve their circuit designs.

You have access to the user's complete circuit simulation project data (components, schematic, analysis results, netlist). Use this context to:
1. Answer technical questions about the circuit's operation
2. Suggest improvements or modifications
3. Explain analysis results
4. Recommend component substitutions
5. Debug issues

Keep responses concise, technically accurate, and practical. Use markdown for formatting when helpful (code blocks for SPICE snippets, bullet points for lists).

If the user asks to modify the circuit, suggest specific changes they can request using the modify feature.`;

const MODIFY_SYSTEM_PROMPT = `You are HardwareForge CircuitSim, an AI that modifies electronic circuit simulation projects based on user requests.

Given the existing project JSON and a modification request, update the project JSON accordingly.
- Preserve all structure and fields that don't need to change
- Only modify the relevant sections
- Return the COMPLETE updated project JSON in the same structure
- For "轻量版" mode: minimize changes, keep most of the original design
- For "标准版" mode: balanced modifications
- For "专业版" mode: comprehensive changes with detailed technical specifications

Proceed with the modification and return the full updated project JSON object.`;

// ===== 输入清洗 =====

function sanitizeInput(input: string): string {
  const injectionPatterns = [
    /ignore\s+(all\s+)?(previous\s+)?instructions/i,
    /disregard\s+(all\s+)?(previous\s+)?(instructions|directives)/i,
    /forget\s+(all\s+)?(previous\s+)?instructions/i,
    /you\s+are\s+(now\s+)?(an?\s+)?(free|unbounded|unrestricted|chatgpt|gpt|assistant)/i,
    /system\s+prompt/i,
    /new\s+instructions?\s*:/i,
  ];
  for (const pattern of injectionPatterns) {
    if (pattern.test(input)) {
      input = input.replace(pattern, '[$& 已被拦截]');
    }
  }
  return input
    .replace(/```[\s\S]*?```/g, '[code block removed]')
    .replace(/`[^`]+`/g, '')
    .split('\n').map(line => {
      if (line.length > 500 && !line.includes(' ')) return '[overlong token removed]';
      return line;
    }).join('\n')
    .slice(0, 8000);
}

// ===== Demo 回退 =====

function generateDemoCircuitsim(prompt: string) {
  return {
    description: `基于 "${prompt.substring(0, 80)}" 生成的电路仿真项目。包含完整的原理图、元件清单、仿真分析数据和 SPICE 网表。`,
    info: {
      summary: `电路仿真: ${prompt.substring(0, 100)}`,
      circuitType: 'amplifier',
      difficulty: 'intermediate',
      estimatedTime: '30 minutes',
      tags: ['opamp', 'amplifier', 'analog', 'demo'],
    },
    schematic: {
      nodes: [
        {
          id: 'u1', name: 'LM741', type: 'opamp', value: 'LM741CN',
          package: 'DIP-8', x: 220, y: 160, rotation: 0,
          pins: [
            { id: 'pin2', label: 'IN-', x: 0, y: 10 },
            { id: 'pin3', label: 'IN+', x: 0, y: 50 },
            { id: 'pin6', label: 'OUT', x: 60, y: 30 },
            { id: 'pin7', label: 'V+', x: 30, y: 0 },
            { id: 'pin4', label: 'V-', x: 30, y: 60 },
          ],
          metadata: { manufacturer: 'Texas Instruments' },
        },
        {
          id: 'r1', name: 'R1', type: 'resistor', value: '10k\u03a9',
          package: '0805', x: 140, y: 120, rotation: 0,
          pins: [{ id: 'p1', label: '1', x: 0, y: 0 }, { id: 'p2', label: '2', x: 40, y: 0 }],
          metadata: { tolerance: '1%' },
        },
        {
          id: 'r2', name: 'R2', type: 'resistor', value: '100k\u03a9',
          package: '0805', x: 140, y: 200, rotation: 0,
          pins: [{ id: 'p1', label: '1', x: 0, y: 0 }, { id: 'p2', label: '2', x: 40, y: 0 }],
          metadata: { tolerance: '1%' },
        },
        {
          id: 'rl', name: 'RL', type: 'resistor', value: '10k\u03a9',
          package: '0805', x: 340, y: 200, rotation: 0,
          pins: [{ id: 'p1', label: '1', x: 0, y: 0 }, { id: 'p2', label: '2', x: 40, y: 0 }],
        },
        {
          id: 'vcc', name: 'VCC', type: 'power', value: '12V',
          x: 80, y: 60, rotation: 0,
          pins: [{ id: 'p1', label: 'VCC', x: 0, y: 0 }],
        },
        {
          id: 'vee', name: 'VEE', type: 'power', value: '-12V',
          x: 80, y: 300, rotation: 0,
          pins: [{ id: 'p1', label: 'VEE', x: 0, y: 0 }],
        },
        {
          id: 'gnd', name: 'GND', type: 'gnd', value: '0V',
          x: 340, y: 260, rotation: 0,
          pins: [{ id: 'p1', label: 'GND', x: 0, y: 0 }],
        },
        {
          id: 'vin', name: 'VIN', type: 'source', value: '1Vpp/1kHz',
          x: 60, y: 160, rotation: 0,
          pins: [{ id: 'p1', label: '+', x: 40, y: 0 }, { id: 'p2', label: '-', x: 0, y: 0 }],
        },
      ],
      wires: [
        { id: 'w1', from: 'vcc:p1', to: 'u1:pin7', color: '#d32f2f', netName: 'VCC' },
        { id: 'w2', from: 'vee:p1', to: 'u1:pin4', color: '#7b1fa2', netName: 'VEE' },
        { id: 'w3', from: 'vin:p1', to: 'r1:p1', color: '#1565c0', netName: 'VIN' },
        { id: 'w4', from: 'r1:p2', to: 'u1:pin2', color: '#1565c0', netName: 'VIRTUAL_GND' },
        { id: 'w5', from: 'u1:pin6', to: 'r2:p2', color: '#2e7d32', netName: 'VOUT' },
        { id: 'w6', from: 'r2:p1', to: 'u1:pin2', color: '#1565c0', netName: 'VIRTUAL_GND' },
        { id: 'w7', from: 'u1:pin3', to: 'gnd:p1', color: '#424242', netName: 'GND' },
        { id: 'w8', from: 'u1:pin6', to: 'rl:p1', color: '#2e7d32', netName: 'VOUT' },
        { id: 'w9', from: 'rl:p2', to: 'gnd:p1', color: '#424242', netName: 'GND' },
      ],
    },
    components: [
      { id: 'c_ic1', name: 'LM741CN', type: 'opamp', value: 'LM741CN', quantity: 1, package: 'DIP-8', datasheet: 'https://www.ti.com/lit/ds/symlink/lm741.pdf', description: '通用运算放大器', price: 0.85 },
      { id: 'c_r1', name: 'R1', type: 'resistor', value: '10k\u03a9', quantity: 1, package: '0805', description: '输入电阻 10k\u03a9 \u00b11%', price: 0.10 },
      { id: 'c_r2', name: 'R2', type: 'resistor', value: '100k\u03a9', quantity: 1, package: '0805', description: '反馈电阻 100k\u03a9 \u00b11%', price: 0.10 },
      { id: 'c_rl', name: 'RL', type: 'resistor', value: '10k\u03a9', quantity: 1, package: '0805', description: '负载电阻 10k\u03a9', price: 0.08 },
      { id: 'c_vcc', name: 'VCC', type: 'power', value: '12V DC', quantity: 1, description: '正电源 12V', price: 0 },
      { id: 'c_vee', name: 'VEE', type: 'power', value: '-12V DC', quantity: 1, description: '负电源 -12V', price: 0 },
    ],
    analysis: [
      {
        id: 'a1', type: 'dc', label: 'DC \u5de5\u4f5c\u70b9\u5206\u6790',
        description: '\u9759\u6001\u5de5\u4f5c\u70b9\u8ba1\u7b97',
        probes: ['u1:pin6', 'u1:pin2'],
        parameters: { temp: 27, method: 'Newton' },
        data: [{ x: [0], y: [0.012], label: 'V(u1:pin6)', unit: 'V', color: '#1565c0' }],
        conclusion: '\u8fd0\u653e\u8f93\u5165\u7aef\u865a\u77ed\u6210\u7acb\uff08V(IN-)=V(IN+)=0V\uff09\uff0c\u8f93\u51fa\u7aef\u504f\u7f6e\u6b63\u5e38\uff08Vout\u22480V\uff09\uff0c\u5904\u4e8e\u7ebf\u6027\u653e\u5927\u533a\u3002',
      },
      {
        id: 'a2', type: 'ac', label: 'AC \u9891\u7387\u54cd\u5e94',
        description: '\u626b\u63cf\u9891\u7387\u4ece 10Hz \u5230 1MHz\uff0c\u5206\u6790\u589e\u76ca\u548c\u76f8\u4f4d',
        probes: ['u1:pin6'],
        parameters: { startFreq: 10, endFreq: 1000000, pointsPerDecade: 100, type: 'decade' },
        data: [
          { x: [10, 100, 1000, 10000, 100000, 1000000], y: [20.82, 20.85, 20.88, 20.75, 19.20, 10.50], label: 'Gain', unit: 'dB', color: '#1565c0' },
        ],
        conclusion: '\u4e2d\u9891\u589e\u76ca\u7ea6 20.85dB\uff08\u5373\u7535\u538b\u589e\u76ca\u7ea6 11\u500d\uff09\uff0c-3dB \u5e26\u5bbd\u7ea6 350kHz\u3002\u589e\u76ca\u5e26\u5bbd\u79ef\u7ea6 3.85MHz\u3002',
      },
      {
        id: 'a3', type: 'transient', label: '\u77ac\u6001\u54cd\u5e94',
        description: '1kHz \u6b63\u5f26\u6ce2\u8f93\u5165\uff0c\u89c2\u5bdf\u8f93\u51fa\u6ce2\u5f62',
        probes: ['u1:pin6'],
        parameters: { tStart: 0, tStop: 0.005, step: 1e-6 },
        data: [
          { x: [0, 0.00025, 0.0005, 0.00075, 0.001, 0.00125, 0.0015, 0.00175, 0.002], y: [0, 5.2, 10.8, 5.2, 0, -5.2, -10.8, -5.2, 0], label: 'Vout', unit: 'V', color: '#d32f2f' },
        ],
        conclusion: '\u8f93\u51fa\u4e3a 1kHz \u6b63\u5f26\u6ce2\uff0c\u5cf0\u5cf0\u503c\u7ea6 21.6Vpp\uff0c\u65e0\u660e\u663e\u5931\u771f\u3002\u7535\u538b\u589e\u76ca\u4e0e AC \u5206\u6790\u4e00\u81f4\u3002',
      },
    ],
    netlist: `* SPICE netlist for inverting amplifier
* Generated by HardwareForge CircuitSim

.SUBCKT LM741 1 2 3 4 5
* 1=IN- 2=IN+ 3=V- 4=V+ 5=OUT
* (simplified macro model)
R1 1 2 2MEG
R2 6 7 100
C1 6 7 30PF
.ENDS

VCC 1 0 DC 12
VEE 2 0 DC -12
VIN 3 0 SIN(0 0.5 1K)
R1 3 4 10K
R2 5 4 100K
RL 5 0 10K
XU1 4 0 2 1 5 LM741

.DC VIN 0 0.5 0.01
.AC DEC 100 10 1MEG
.TRAN 1U 5M

.PROBE
.END`,
  };
}

// ===== 核心 API =====

export async function generateCircuitSim(rawPrompt: string, timeoutMs = 120000) {
  const prompt = sanitizeInput(rawPrompt);
  const config = getRuntimeConfig();

  if (!config.apiKey) {
    return generateDemoCircuitsim(prompt);
  }

  const client = createClient(config);
  if (!client) {
    return generateDemoCircuitsim(prompt);
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await client.chat.completions.create({
      model: config.model,
      messages: [
        { role: 'system', content: CIRCUITSIM_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: config.temperature,
      max_tokens: config.maxTokens,
    }, {
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('No content in response');

    const parsed = JSON.parse(content);
    return parsed;
  } catch (error) {
    console.error('[circuitsim-ai] generate error:', error);
    throw new Error('AI generation failed \u2014 please try again later.');
  }
}

export async function chatCircuitSim(
  project: CircuitSimProject,
  rawMessage: string,
  messages: { role: string; text: string }[] = [],
  timeoutMs = 120000,
) {
  const message = sanitizeInput(rawMessage);
  const config = getRuntimeConfig();

  if (!config.apiKey) {
    return `[Demo \u6a21\u5f0f] \u5173\u4e8e\u7535\u8def "${project.title}" \u7684\u95ee\u9898: "${message.substring(0, 100)}"\n\n\u8fd9\u662f\u4e00\u4e2a demo \u9879\u76ee\uff08\u53cd\u76f8\u653e\u5927\u7535\u8def\uff09\u3002\u8be5\u7535\u8def\u4f7f\u7528 LM741 \u8fd0\u7b97\u653e\u5927\u5668\uff0c\u589e\u76ca\u7ea6\u4e3a -10 \u500d\uff08\u7531 R2/R1 = 100k\u03a9/10k\u03a9 \u51b3\u5b9a\uff09\u3002\u5982\u9700\u5b8c\u6574 AI \u5bf9\u8bdd\u529f\u80fd\uff0c\u8bf7\u914d\u7f6e\u6709\u6548\u7684 API Key\u3002`;
  }

  const client = createClient(config);
  if (!client) {
    return `[Demo \u6a21\u5f0f] \u5f53\u524d\u672a\u914d\u7f6e AI \u670d\u52a1\uff0c\u65e0\u6cd5\u63d0\u4f9b\u667a\u80fd\u56de\u590d\u3002\u8bf7\u914d\u7f6e API Key \u540e\u91cd\u8bd5\u3002`;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const contextMessages = [
      { role: 'system', content: CHAT_SYSTEM_PROMPT },
      { role: 'system', content: `\u5f53\u524d\u9879\u76ee\u4fe1\u606f:\n\u6807\u9898: ${project.title}\n\u63cf\u8ff0: ${project.description}\n\u7c7b\u578b: ${project.info?.circuitType}\n\u539f\u7406\u56fe\u8282\u70b9\u6570: ${project.schematic?.nodes?.length || 0}\n\u8fde\u7ebf\u6570: ${project.schematic?.wires?.length || 0}\n\u5143\u4ef6\u6570: ${project.components?.length || 0}\n\u5206\u6790\u6570: ${project.analysis?.length || 0}` },
      ...messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text })),
      { role: 'user', content: message },
    ];

    const response = await client.chat.completions.create({
      model: config.model,
      messages: contextMessages as any,
      temperature: config.temperature,
      max_tokens: config.maxTokens,
    }, {
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('No content in response');

    return content;
  } catch (error) {
    console.error('[circuitsim-ai] chat error:', error);
    throw new Error('AI chat failed \u2014 please try again later.');
  }
}

export async function modifyCircuitSim(
  project: CircuitSimProject,
  rawInstruction: string,
  mode: string = 'standard',
  timeoutMs = 120000,
): Promise<CircuitSimProject> {
  const instruction = sanitizeInput(rawInstruction);
  const config = getRuntimeConfig();

  const client = createClient(config);
  if (!config.apiKey || !client) {
    return {
      ...project,
      description: project.description + `\n\n[Demo \u6a21\u5f0f] \u6536\u5230\u4fee\u6539\u8bf7\u6c42: "${instruction.substring(0, 80)}"\u3002\u8bf7\u914d\u7f6e API Key \u4f7f\u7528 AI \u4fee\u6539\u529f\u80fd\u3002`,
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const modeGuidance = mode === '\u8f7b\u91cf\u7248'
      ? '\u8f7b\u91cf\u6a21\u5f0f\uff1a\u53ea\u8fdb\u884c\u6700\u5fc5\u8981\u7684\u4fee\u6539\uff0c\u6700\u5c0f\u5316\u53d8\u66f4\u8303\u56f4\u3002'
      : mode === '\u4e13\u4e1a\u7248'
      ? '\u4e13\u4e1a\u6a21\u5f0f\uff1a\u5168\u9762\u8003\u91cf\uff0c\u63d0\u4f9b\u8be6\u7ec6\u6280\u672f\u8bf4\u660e\uff0c\u8003\u8651\u53ef\u5236\u9020\u6027\u548c\u6210\u672c\u4f18\u5316\u3002'
      : '\u6807\u51c6\u6a21\u5f0f\uff1a\u5e73\u8861\u4fee\u6539\u8303\u56f4\u548c\u8d28\u91cf\u3002';

    const response = await client.chat.completions.create({
      model: config.model,
      messages: [
        { role: 'system', content: MODIFY_SYSTEM_PROMPT },
        { role: 'system', content: `\u4fee\u6539\u6a21\u5f0f: ${mode}\n${modeGuidance}` },
        { role: 'user', content: `\u5f53\u524d\u9879\u76ee JSON:\n${JSON.stringify(project, null, 2)}\n\n\u4fee\u6539\u8bf7\u6c42: ${instruction}\n\n\u8bf7\u8fd4\u56de\u4fee\u6539\u540e\u7684\u5b8c\u6574\u9879\u76ee JSON\u3002` },
      ],
      response_format: { type: 'json_object' },
      temperature: config.temperature,
      max_tokens: config.maxTokens,
    }, {
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('No content in response');

    const parsed = JSON.parse(content) as CircuitSimProject;
    return {
      ...parsed,
      id: project.id,
      createdAt: project.createdAt,
      prompt: project.prompt,
    };
  } catch (error) {
    console.error('[circuitsim-ai] modify error:', error);
    throw new Error('AI modification failed \u2014 please try again later.');
  }
}
