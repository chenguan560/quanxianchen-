// ============================================================
// 部署面板 Amazon 产品搜索服务
// 三个部署面板（制造部署、固件部署、DevOps 部署）各自独立搜索
// ============================================================

import { searchAmazonProducts } from './amazon-scraper.js';
import type { AmazonSearchResponse } from '../../shared/types.js';

// ============================================================
// 辅助：从项目标题提取有意义的搜索关键词
// ============================================================

/** 常见停用词（按需扩展） */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'with',
  'and', 'or', 'is', 'it', 'as', 'by', 'be', 'this', 'that',
  'project', 'sensor', 'module', 'board', 'kit', 'using', 'based',
  'simple', 'basic', 'advanced', 'smart', 'wireless', 'mini', 'pro',
]);

/**
 * 从项目标题提取关键词（去掉停用词，保留有意义的词干）
 */
function extractKeywords(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')  // 去除非字母数字字符
    .split(/\s+/)
    .filter(word => word.length > 1 && !STOP_WORDS.has(word))
    .slice(0, 5);  // 最多取 5 个关键词
}

// ============================================================
// 制造部署（Manufacturing Deploy）
// 搜索：电子元器件、PCBA 工具、焊接工具、测试设备
// ============================================================

/**
 * 搜索制造部署相关部件（电子元器件、PCBA 工具）
 */
export async function searchManufacturingParts(
  projectTitle: string,
): Promise<AmazonSearchResponse> {
  const keywords = extractKeywords(projectTitle);

  // 构建制造相关查询：关键词 + 电子元器件/工具上下文
  const queryParts = [...keywords];

  // 如果标题没有明显的工具/元器件关键词，添加默认上下文
  const hasComponentKeywords = keywords.some(k =>
    ['resistor', 'capacitor', 'led', 'transistor', 'mosfet', 'diode',
     'sensor', 'module', 'component', 'electronic', 'pcb', 'pca',
     'tool', 'soldering', 'multimeter', 'oscilloscope', 'power',
     'relay', 'display', 'breadboard', 'jumper'].includes(k)
  );

  if (!hasComponentKeywords) {
    queryParts.push('electronic', 'components', 'kit');
  }

  const query = queryParts.join(' ');
  return searchAmazonProducts(query, 20);
}

// ============================================================
// 固件部署（Firmware Deploy）
// 搜索：开发板、编程器/调试器、USB-UART 适配器
// ============================================================

/**
 * 搜索固件部署相关部件（开发板、编程器）
 */
export async function searchFirmwareParts(
  projectTitle: string,
): Promise<AmazonSearchResponse> {
  const keywords = extractKeywords(projectTitle);

  // 构建固件部署相关查询
  const queryParts = [...keywords];

  // 检查是否已有开发板/编程器关键词
  const hasFirmwareKeywords = keywords.some(k =>
    ['esp32', 'esp8266', 'arduino', 'stm32', 'raspberry', 'pico',
     'fpga', 'nodemcu', 'development', 'dev', 'board',
     'programmer', 'debugger', 'stlink', 'jlink', 'ftdi',
     'uart', 'adapter', 'serial', 'usb'].includes(k)
  );

  if (!hasFirmwareKeywords) {
    queryParts.push('dev', 'board', 'programmer');
  }

  const query = queryParts.join(' ');
  return searchAmazonProducts(query, 20);
}

// ============================================================
// DevOps 部署（DevOps Deploy）
// 搜索：IoT 网关、边缘计算设备、网络模块、LoRa/WiFi
// ============================================================

/**
 * 搜索 DevOps 相关硬件（IoT 网关、边缘计算设备）
 */
export async function searchDevOpsParts(
  projectTitle: string,
): Promise<AmazonSearchResponse> {
  const keywords = extractKeywords(projectTitle);

  // 构建 DevOps 相关查询
  const queryParts = [...keywords];

  // 检查是否已有边缘计算/IoT/网络关键词
  const hasDevOpsKeywords = keywords.some(k =>
    ['iot', 'gateway', 'edge', 'raspberry', 'jetson', 'nuc',
     'server', 'cloud', 'network', 'router', 'wifi', 'lora',
     'esp32', 'ethernet', 'mqtt', 'sensor', 'relay',
     'embedded', 'linux', 'computer', 'mini', 'pc'].includes(k)
  );

  if (!hasDevOpsKeywords) {
    queryParts.push('IoT', 'gateway', 'edge', 'computing');
  }

  const query = queryParts.join(' ');
  return searchAmazonProducts(query, 20);
}
