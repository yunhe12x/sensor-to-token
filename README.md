# Sensor to First Token

面向 NVIDIA Thor 的具身端侧推理项目。相较于 FPGA 信号透传后由 GPU 做预处理的参考配置，改进路径将部分转换前移到 FPGA，结合 SoC 数据交付与零拷贝运行时缩短采集至首个 token 的等待时间。

[项目页](https://yunhe12x.github.io/sensor-to-token/) · [高性能推理专题](https://yunhe12x.github.io/haokun12x.github.io/systems/inference/#sensor)

| 入口 | 工程问题 |
|---|---|
| [架构对照](index.html#architecture) | 逐段核对原厂直通和自研在途处理的交付边界 |
| [多传感器采集](index.html#timing) | 让腕部图像迟到，区分观测错位、过期与缺帧 |
| [共享缓冲交接](index.html#handoff) | 区分 DMA 写完成、读取可见和最后一名读者释放 |
| [行步幅反例](index.html#layout) | 同一帧读取 9 个像素，改变步幅后逐个核对误差 |
| [端到端性能](index.html#performance) | 核对 TTFT 归一化总量，改变编码器空闲时刻，按截止预算重算合成样本超期比例 |
| [实验台](index.html#lab) | 模拟流水线背压。独立的 NCCL 案例展示多卡归约 |
| [排障问题](index.html#stack) · [工程手记](index.html#notes) | 从现场症状追到时序、内存模型和接口约定 |

## 预览

浏览器打开 `index.html` 即可。页面使用原生 HTML、CSS 和 JavaScript，无需安装依赖或构建。在线字体不可用时会回退到系统字体。

浏览器回归需要 Node.js、Playwright Core 与 Edge，可在安装依赖后运行 `node tests/case.cjs`。如使用 Chrome，可设置环境变量 `BROWSER_CHANNEL=chrome`。

部署至 GitHub Pages 时，在仓库的 **Settings → Pages** 将 **Source** 设为 **GitHub Actions**。推送到 `main` 会运行仓库的 Pages 部署工作流。资源路径支持 GitHub Pages 项目子路径。

## 数据与案例口径

- 项目说明提供的端到端 TTFT 相对结果约为 **1.00× → 0.60×**，以该项目采用的原厂直通路径为基线。
- 无锡工厂的采集时序抖动降幅来自另一项现场交付。多机推理的锁等待复盘同样独立于 Thor 项目的相对结果。
- 阶段配比与尾延迟视图使用示意模型。时间窗口、槽位交接、NCCL 与 FPGA 实验均使用独立的教学输入。接口文档用于解释同步边界，不公开实际硬件参数或内部驱动。
- 页面中的硬件图为概念渲染。专利状态按项目说明标注为已申请。
