(() => {
  "use strict";

  const root = document.getElementById("benchmark-view");
  if (!root) return;

  const stages = [
    {
      label: "传感采集", reference: 8, custom: 8,
      explanation: "曝光和读取由传感器时序约束。对照时固定输入分辨率、帧率与曝光配置。"
    },
    {
      label: "FPGA 流水线", reference: 5, custom: 8,
      explanation: "用行缓冲和流式流水线在数据到达时完成格式转换及规则的中间处理。示例为这段前移的工作保留了更长预算。"
    },
    {
      label: "总线 / DMA", reference: 15, custom: 9,
      explanation: "用下游可直接消费的布局交付数据，观察每帧传输字节、DMA 排队和内存读写流量如何变化。"
    },
    {
      label: "同步与交付", reference: 12, custom: 6,
      explanation: "以缓冲区所有权转换和完成事件衔接生产者与消费者，测量从 DMA 完成到首个消费 kernel 开始的间隔。"
    },
    {
      label: "GPU 预处理", reference: 35, custom: 4,
      explanation: "将规则的信号处理放到 FPGA，减少 GPU 的格式转换、kernel 启动与中间张量访存。这里用示例突出这段关键路径。"
    },
    {
      label: "Vision / Prefill", reference: 25, custom: 25,
      explanation: "对照中固定视觉编码器和推理引擎。上游交付提前后，首 Token 可以提早出现，示例为模型计算保留相同预算。"
    }
  ];
  const axis = [0, 0.25, 0.5, 0.75, 1];
  const quantiles = [0.5, 0.95, 0.99, 0.999];
  const tailMax = 1.6;
  const sampleCount = 20_000;
  const sampleSeed = 41_027;

  const format = value => value.toFixed(2) + "×";
  const percentage = (value, max) => (value / max) * 100 + "%";

  function axisLabels(ticks, max) {
    return `<div class="bench-axis" aria-hidden="true">${ticks.map(value =>
      `<span style="--position:${percentage(value, max)}">${value.toFixed(2)}</span>`
    ).join("")}</div>`;
  }

  function timelineRow(label, trace, totalLabel) {
    return `<div class="bench-plot-row bench-timeline-row">
      <div class="bench-series-label">${label}</div>
      <div class="bench-track bench-track-${trace}" role="group" aria-label="${label}的阶段耗时示意">
        ${stages.map(({ label: stageLabel, [trace]: units }, index) =>
          `<button type="button" class="bench-segment" data-stage="${index}" data-shade="${index}" tabindex="-1"
            style="--width:${units}%"
            aria-label="${stageLabel}，${format(units / 100)}"
            title="${stageLabel} · ${format(units / 100)}" aria-pressed="false"></button>`
        ).join("")}
      </div>
      <b class="bench-total bench-total-${trace}">${totalLabel}</b>
    </div>`;
  }

  function timelineView() {
    return `<section id="bench-timeline" class="bench-view" aria-label="端到端首 Token 延迟">
      <div class="bench-plot">
        <div class="bench-plot-row bench-axis-row">
          <span></span>${axisLabels(axis, 1)}<span></span>
        </div>
        ${timelineRow("原厂直通", "reference", "1.00×")}
        ${timelineRow("自研在途处理", "custom", "≈0.60×")}
      </div>
      <div class="bench-legend" role="group" aria-label="选择要查看的流水线阶段">
        ${stages.map(({ label }, index) =>
          `<button type="button" class="bench-stage-key" data-stage="${index}" data-shade="${index}" aria-pressed="false">
            <i aria-hidden="true"></i>${label}
          </button>`
        ).join("")}
      </div>
      <div class="bench-detail" aria-live="polite" aria-atomic="true"></div>
      <p class="bench-disclosure">总量来自项目摘要，按原厂方案归一化。各阶段用示例值说明关键路径，阶段耗时及重叠关系以同步后的采集轨迹为准。</p>
    </section>`;
  }

  function randomSequence(seed) {
    let state = seed;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function tailSamples() {
    const random = randomSequence(sampleSeed);
    const exampleA = [];
    const exampleB = [];
    for (let i = 0; i < sampleCount; i += 1) {
      const noise = random();
      const spike = random();
      const burst = random();
      exampleA.push(0.68 + 0.34 * noise + (spike < 0.04 ? 0.52 * burst : 0));
      exampleB.push(0.43 + 0.24 * noise + (spike < 0.008 ? 0.24 * burst : 0));
    }
    return [exampleA, exampleB].map(samples => samples.sort((left, right) => left - right));
  }

  function tailView() {
    const [exampleA, exampleB] = tailSamples();
    const rows = quantiles.map(quantile => {
      const rank = Math.ceil(sampleCount * quantile) - 1;
      const a = exampleA[rank];
      const b = exampleB[rank];
      return `<div class="bench-plot-row bench-tail-row">
        <b class="bench-percentile">P${quantile * 100}</b>
        <div class="bench-tail-track" aria-hidden="true">
          <span class="bench-tail-gap" style="--left:${percentage(b, tailMax)};--width:${percentage(a - b, tailMax)}"></span>
          <i class="bench-dot bench-a" style="--position:${percentage(a, tailMax)}"></i>
          <i class="bench-dot bench-b" style="--position:${percentage(b, tailMax)}"></i>
        </div>
        <span class="bench-tail-values">
          <span><span class="bench-for-reader">示例 A </span>${format(a)}</span>
          <span><span class="bench-for-reader">示例 B </span>${format(b)}</span>
        </span>
      </div>`;
    }).join("");
    return `<section id="bench-tail" class="bench-view" aria-label="尾延迟合成样本图" hidden>
      <div class="bench-tail-key"><b>合成样本</b><span><i class="bench-dot bench-a" aria-hidden="true"></i>示例 A</span><span><i class="bench-dot bench-b" aria-hidden="true"></i>示例 B</span></div>
      <div class="bench-plot">
        <div class="bench-plot-row bench-axis-row">
          <span></span>${axisLabels([0, 0.4, 0.8, 1.2, 1.6], tailMax)}<span></span>
        </div>
        ${rows}
      </div>
      <p class="bench-disclosure">每组 20,000 个合成样本，随机数种子 41027，按最近秩法计算分位数。模型给两组注入不同幅度与频率的排队尖峰，用于演示 P99.9 对极少数慢样本的敏感度。图上数值仅来自模拟。</p>
    </section>`;
  }

  root.innerHTML = `<div class="bench-controls" role="group" aria-label="选择评测视图">
    <button type="button" data-bench="timeline" aria-controls="bench-timeline" aria-pressed="true">TTFT 瀑布图</button>
    <button type="button" data-bench="tail" aria-controls="bench-tail" aria-pressed="false">尾延迟分布</button>
  </div>${timelineView()}${tailView()}`;

  const detail = root.querySelector(".bench-detail");
  const stageButtons = root.querySelectorAll("[data-stage]");
  const viewButtons = root.querySelectorAll("[data-bench]");
  function selectStage(index) {
    const { label, reference, custom, explanation } = stages[index];
    stageButtons.forEach(button => {
      button.setAttribute("aria-pressed", Number(button.dataset.stage) === index);
    });
    detail.innerHTML = `<div><b>${label}</b><span>${format(reference / 100)} → ${format(custom / 100)}</span></div><p>${explanation}</p>`;
  }
  selectStage(4);

  root.addEventListener("click", event => {
    const stage = event.target.closest("[data-stage]");
    if (stage) selectStage(Number(stage.dataset.stage));
    const view = event.target.closest("[data-bench]");
    if (view) {
      viewButtons.forEach(button => {
        const active = button === view;
        button.setAttribute("aria-pressed", active);
        document.getElementById(button.getAttribute("aria-controls")).hidden = !active;
      });
    }
  });
})();
