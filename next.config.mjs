export default {
  devIndicators: false,
  ...(process.env.LENS_BUNDLE==="1"?{output:"standalone",distDir:".desktop-next",outputFileTracingExcludes:{"/*":["./.local/**/*","./desktop/**/*","./.env*"]}}:{}),
  outputFileTracingRoot: process.cwd(),
  experimental: { cpus: 2 },
};
