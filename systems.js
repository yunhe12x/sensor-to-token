(() => {
  const root = document.documentElement;
  const theme = document.getElementById('theme');
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function setTheme(value) {
    root.dataset.theme = value;
    theme.setAttribute('aria-label', value === 'light' ? '使用深色主题' : '使用浅色主题');
    themeColor.content = value === 'light' ? '#f2f3ee' : '#101212';
  }

  try {
    if (localStorage.getItem('sensor-to-token-theme') === 'light') setTheme('light');
  } catch {
    // The theme control still works if local storage is disabled.
  }

  theme.addEventListener('click', () => {
    const value = root.dataset.theme === 'light' ? 'dark' : 'light';
    setTheme(value);
    try { localStorage.setItem('sensor-to-token-theme', value); } catch { /* Optional persistence. */ }
  });

  const stages = {
    'reference-capture': {
      title: '采集时钟与帧标记',
      description: '给传感器输入打上可追踪的帧号和时间戳。TTFT 的起点按同一条采集事件定义，避免把曝光等待或入口排队只计入一条路径。',
      check: '比较时固定输入、模型、载荷与采集边界。',
    },
    passthrough: {
      title: '基线 FPGA 透传',
      description: '在项目采用的参考配置里，FPGA 负责桥接输入与外发。跨接口的格式或布局工作推迟到 GPU 侧，采集阶段与更多信号处理的重叠机会留在了关键路径上。',
      check: '区分 FPGA 透传阶段的队列等待与链路传输。',
    },
    'reference-memory': {
      title: '写入设备可访问内存',
      description: '直通消除了 Host 中转拷贝。GPU 若重新读入数据做转换并写回中间结果，仍会占用设备侧的内存带宽，并与下游计算共享资源。',
      check: '测量输入字节、中间读写及并发时的内存压力。',
    },
    preprocess: {
      title: 'GPU 预处理的排队与带宽',
      description: '追踪帧到达、Kernel 提交、实际启动和结束事件。把提交到启动的排队气泡与 Kernel 执行分开，定位 Vision Encoder 等待的生产者。',
      check: '将排队与 Kernel 时间分开归因，避免重复计入重叠区间。',
    },
    'reference-model': {
      title: '基线路径上的 Vision 与 Prefill',
      description: '下游从满足布局和依赖约束的输入开始执行。首 Token 的时间包含输入等待、编码、Prefill 及首步输出。',
      check: '锁定首 Token 观测点，匹配输入、模型与运行配置。',
    },
    capture: {
      title: '连续采样与帧边界',
      description: '用帧序号把采集标记与 DMA 完成标记关联起来。输入路径若无法暂停，需要为过载定义有限缓冲和显式丢帧策略。',
      check: '覆盖采集抖动、帧边界与队列满载。',
    },
    stream: {
      title: '流式信号转换',
      description: '用行缓冲保留有限的空间窗口，把格式转换和适合定长流水的算子放在封包前。连续输入时，捕获、处理与外发可以重叠。',
      check: '验证启动延迟、稳态 II 与阻塞后的恢复。',
    },
    interconnect: {
      title: '互联、DMA 与缓冲区所有权',
      description: '经过整形的数据由 DMA 写入已约定的缓冲区。描述符携带位置信息和有效范围，槽位按生产、消费、回收三个阶段轮转。',
      check: '检验突发长度、队列深度与槽位复用时的竞态。',
    },
    runtime: {
      title: 'Thor 底层运行时交付',
      description: '以内存布局和同步事件明确生产者与消费者的边界。驱动或运行时提供对写入可见性的保证后，推理队列才能安全消费目标缓冲。',
      check: '检查目标平台的可见性规则并注入乱序完成。',
    },
    model: {
      title: '更早启动的模型前端',
      description: '当输入满足模型约定，Vision Encoder 可以跟随具体帧的完成事件进入执行。把流水线剩余预处理和首 Token 输出继续留在同一时间线上。',
      check: '对比首 Token 分位数与并发负载下的超期率。',
    },
  };

  const paths = document.getElementById('arch-paths');
  const key = document.getElementById('arch-key');
  const name = document.getElementById('arch-name');
  const description = document.getElementById('arch-description');
  const check = document.getElementById('arch-check');

  paths.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-stage]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;

    paths.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');

    const stage = stages[button.dataset.stage];
    const lane = button.closest('.arch-row').classList.contains('optimized') ? 'CO-DESIGN' : 'REFERENCE';
    key.textContent = lane + ' / ' + button.querySelector('span').textContent;
    name.textContent = stage.title;
    description.textContent = stage.description;
    check.textContent = stage.check;
  });
})();
