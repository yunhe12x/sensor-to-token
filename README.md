# Sensor to First Token

独立的高性能系统作品集。以面向 NVIDIA Thor 的具身实时推理案例贯穿 FPGA 流式处理、SoC 互联、NCCL 集合通信语义、零拷贝交付与 TTFT 分析。

## 预览

浏览器打开 `index.html` 即可。页面使用原生 HTML、CSS 和 JavaScript，无需安装依赖或构建。在线字体不可用时会回退到系统字体。

部署至 GitHub Pages 时，在仓库的 **Settings → Pages** 将 **Source** 设为 **GitHub Actions**。推送到 `main` 会运行仓库的 Pages 部署工作流。资源路径支持 GitHub Pages 项目子路径。

## 数据与案例口径

- 项目说明提供的端到端 TTFT 相对结果约为 **1.00× → 0.60×**，以该项目采用的原厂直通路径为基线。
- 阶段配比与尾延迟视图使用示意模型。NCCL 与 FPGA 实验台使用独立的教学输入。
- 页面中的硬件图为概念渲染。专利状态按项目说明标注为已申请。
