// ============================================================
// NetlistTab — 网表查看器
// ============================================================

import { useTranslation } from 'react-i18next';
import { IconEmoji } from '../icons/IconEmoji';

interface NetlistTabProps {
  netlist?: string;
  isLoading?: boolean;
}

export default function NetlistTab({ netlist, isLoading }: NetlistTabProps) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="circuitsim-tab-content netlist-tab">
        <div className="loading-state">
          <div className="spinner" />
          <p>{t('circuitsim.netlist.loading', '正在加载网表...')}</p>
        </div>
      </div>
    );
  }

  if (!netlist) {
    return (
      <div className="circuitsim-tab-content netlist-tab">
        <div className="empty-state">
          <div className="empty-icon"><IconEmoji name="fileText" /></div>
          <h3>{t('circuitsim.netlist.noNetlist', '暂无网表')}</h3>
          <p>{t('circuitsim.netlist.noNetlistHint', '请先添加电路元件并生成网表。')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="circuitsim-tab-content netlist-tab">
      <h2>{t('circuitsim.netlist.title', '电路网表')}</h2>
      <pre className="netlist-viewer">{netlist}</pre>
    </div>
  );
}
