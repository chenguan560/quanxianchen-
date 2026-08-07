import React from 'react';
import SafeImage from '../SafeImage';

interface PartAvatarProps {
  name: string;
  imageUrl?: string;
  size?: number;
}

/**
 * 零件头像：复用 SafeImage（代理、失败重试、字母兜底），避免重复实现。
 * React.memo + 稳定 proxyOptions：PartAvatar 在列表/表格中批量渲染，
 * 未 memo 时父组件每次重渲染都会导致整棵子树重渲。
 */
const PartAvatar = React.memo(function PartAvatarInner({ name, imageUrl, size = 36 }: PartAvatarProps) {
  // size 固定时保持对象引用稳定，避免 SafeImage 内依赖 proxyOptions 引用导致重复渲染
  const proxyOptions = React.useMemo(() => ({ w: size * 2 }), [size]);
  return (
    <SafeImage
      src={imageUrl}
      alt={name}
      size={size}
      className="part-thumb"
      proxyOptions={proxyOptions}
    />
  );
});

export default PartAvatar;
