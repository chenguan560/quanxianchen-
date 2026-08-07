import { describe, it, expect } from 'vitest';
import { isXPath, xpathToCss, XPathUnsupportedError } from './xpath.js';

describe('isXPath', () => {
  it('识别 XPath 与 CSS', () => {
    expect(isXPath('//div')).toBe(true);
    expect(isXPath('/html/body')).toBe(true);
    expect(isXPath('(//a)[1]')).toBe(true);
    expect(isXPath('//*')).toBe(true);
    expect(isXPath('div.item')).toBe(false);
    expect(isXPath('.class')).toBe(false);
    expect(isXPath('')).toBe(false);
  });
});

describe('xpathToCss', () => {
  it('简单路径', () => {
    expect(xpathToCss('//h1')).toBe('h1');
    expect(xpathToCss('/html')).toBe('html');
    expect(xpathToCss('//*')).toBe('*');
  });

  it('后代路径 / 直接子路径', () => {
    expect(xpathToCss('//div//a')).toBe('div a');
    expect(xpathToCss('//div/a')).toBe('div a');
    expect(xpathToCss('//ul//li//span')).toBe('ul li span');
  });

  it('属性谓词', () => {
    // [@class='x'] 是精确相等 → [class="x"]（不能用 .x，token 语义不同）
    expect(xpathToCss('//div[@class="item"]')).toBe('div[class="item"]');
    expect(xpathToCss("//div[@id='main']")).toBe('div#main');
    expect(xpathToCss('//a[@href]')).toBe('a[href]');
    expect(xpathToCss('//a[@data-id="7"]')).toBe('a[data-id="7"]');
    expect(xpathToCss('//a[contains(@href,"pdf")]')).toBe('a[href*="pdf"]');
    // contains(@class,'x') 是子串匹配 → [class*="x"]（不能用 .x）
    expect(xpathToCss('//div[contains(@class,"card")]')).toBe('div[class*="card"]');
  });

  it('位置谓词转 nth-of-type', () => {
    expect(xpathToCss('//li[1]')).toBe('li:nth-of-type(1)');
  });

  it('组合谓词 and', () => {
    expect(xpathToCss('//a[@href and @title]')).toBe('a[href][title]');
  });

  it('不支持的结构抛出 XPathUnsupportedError', () => {
    expect(() => xpathToCss('(//a)[1]')).toThrow(XPathUnsupportedError);
    expect(() => xpathToCss('//a[text()="x"]')).toThrow(/XPath 暂不支持/);
    expect(() => xpathToCss('//a[position()=2]')).toThrow(XPathUnsupportedError);
    // 通配符上的位置谓词无法安全翻译（*:nth-of-type(n) 会命中任意类型元素）
    expect(() => xpathToCss('//*[1]')).toThrow(XPathUnsupportedError);
    expect(() => xpathToCss('//div/*[1]')).toThrow(/通配符/);
  });
});
