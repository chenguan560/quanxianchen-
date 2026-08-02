import React from 'react';
import SafeImage from '../SafeImage';

interface PartAvatarProps {
  name: string;
  imageUrl?: string;
  size?: number;
}

/**
 * 零件头像：复用 SafeImage（代理、失败重试、字母兜底），避免重复实现
 */
const PartAvatar: React.FC<PartAvatarProps> = ({ name, imageUrl, size = 36 }) => {
  return (
    <SafeImage
      src={imageUrl}
      alt={name}
      size={size}
      className="part-thumb"
      proxyOptions={{ w: size * 2 }}
    />
  );
};

export default PartAvatar;
