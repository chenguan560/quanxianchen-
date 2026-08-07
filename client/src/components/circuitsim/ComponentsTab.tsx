// ============================================================
// ComponentsTab — 电路元件列表
// ============================================================

import { useTranslation } from 'react-i18next';
import type { SimComponent } from '../../types';
import { IconEmoji } from '../icons/IconEmoji';
import { safeExternalUrl } from '../../utils/safeUrl';

interface ComponentsTabProps {
  components: SimComponent[];
}

const componentTypeLabels: Record<string, string> = {
  resistor: '电阻',
  capacitor: '电容',
  inductor: '电感',
  voltage_source: '电压源',
  current_source: '电流源',
  diode: '二极管',
  transistor: '三极管',
  opamp: '运算放大器',
  ic: '集成电路',
  connector: '连接器',
  other: '其他',
};

export default function ComponentsTab({ components }: ComponentsTabProps) {
  const { t } = useTranslation();

  if (!components || components.length === 0) {
    return (
      <div className="circuitsim-tab-content components-tab">
        <div className="empty-state">
          <div className="empty-icon"><IconEmoji name="package" /></div>
          <h3>{t('circuitsim.components.noComponents', '暂无元件')}</h3>
          <p>{t('circuitsim.components.noComponentsHint', '请通过聊天或手动添加电路元件。')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="circuitsim-tab-content components-tab">
      <h2>{t('circuitsim.components.title', '电路元件')}</h2>
      <p className="component-count">
        {t('circuitsim.components.count', '共 {{count}} 个元件', { count: components.length })}
      </p>
      <div className="table-responsive">
        <table className="components-table">
          <thead>
            <tr>
              <th>{t('circuitsim.components.ref', '参考编号')}</th>
              <th>{t('circuitsim.components.type', '类型')}</th>
              <th>{t('circuitsim.components.value', '参数')}</th>
              <th>{t('circuitsim.components.quantity', '数量')}</th>
              <th>{t('circuitsim.components.package', '封装')}</th>
              <th>{t('circuitsim.components.datasheet', '数据手册')}</th>
              <th>{t('circuitsim.components.price', '价格')}</th>
              <th>{t('circuitsim.components.description', '描述')}</th>
            </tr>
          </thead>
          <tbody>
            {components.map((comp) => (
              <tr key={comp.name || comp.id}>
                <td className="ref-cell">{comp.name || '-'}</td>
                <td>
                  <span className="component-type-badge">
                    {componentTypeLabels[comp.type] || comp.type || t('circuitsim.components.unknownType', '未知')}
                  </span>
                </td>
                <td className="value-cell">{comp.value || '-'}</td>
                <td className="quantity-cell">{comp.quantity ?? '-'}</td>
                <td className="package-cell">{comp.package || '-'}</td>
                <td className="datasheet-cell">
                  {comp.datasheet && safeExternalUrl(comp.datasheet) ? (
                    <a href={safeExternalUrl(comp.datasheet)} target="_blank" rel="noopener noreferrer">
                      {t('circuitsim.components.datasheetLink', 'Datasheet')}
                    </a>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="price-cell">
                  {comp.price != null ? `$${comp.price.toFixed(2)}` : '-'}
                </td>
                <td>{comp.description || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
