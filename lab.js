(() => {
  const panel = document.getElementById('lab-content');
  const ncclButton = document.getElementById('lab-nccl');
  const fpgaButton = document.getElementById('lab-fpga');
  if (!panel || !ncclButton || !fpgaButton) return;

  const ranks = 4;
  const phaseSteps = ranks - 1;
  const chunkNames = ['A', 'B', 'C', 'D'];
  const wrap = (index) => (index + ranks) % ranks;
  const input = [9, 65, 123, 190, 255, 14];
  const stages = [
    { name: 'Convert', operation: '8 → 10 位定点 · ×4', process: (sample) => sample.value * 4 },
    { name: 'Clamp', operation: '幅度裁剪 · ≤768', process: (sample) => Math.min(sample.value, 768) },
    { name: 'Pack', operation: '写入样本 ID · 16 位', process: (sample) => (sample.id << 10) | sample.value },
  ];
  let activeMode;

  function selectLab(mode) {
    if (mode === activeMode) return;
    activeMode = mode;
    ncclButton.setAttribute('aria-pressed', String(mode === 'nccl'));
    fpgaButton.setAttribute('aria-pressed', String(mode === 'fpga'));
    document.getElementById('lab-title').textContent = mode === 'fpga'
      ? '下游暂停时，哪一拍会停？'
      : '多卡汇总时，谁在等待谁的数据？';
    if (mode === 'nccl') mountRing();
    else mountPipeline();
  }

  function mountRing() {
    panel.innerHTML = `
      <p class="lab-brief">独立训练场景 · 假设四张卡分别统计四种物体的识别次数，每张卡都需要全局总数。推进三轮，先找出哪个 rank 拿到了分片 A 的总数，再推进三轮，检查所有 rank 的结果是否一致。</p>
      <div class="lab-instrument">
        <div class="lab-display">
          <div class="lab-label"><span>RING ALLREDUCE</span><span>4 RANKS · SUM</span></div>
          <div class="lab-ring" role="group" aria-label="四个 Rank 上的分片数值"></div>
          <div class="lab-legend"><span><i class="lab-chip-key"></i>归约完成的分片</span><span>箭头表示相邻 Rank 传输方向</span></div>
        </div>
        <div class="lab-readout">
          <div class="lab-label"><span>COLLECTIVE STEP</span><span data-counter></span></div>
          <div class="lab-status" aria-live="polite"><h4></h4><p></p></div>
          <div class="lab-math"><span>每个 Rank 的总发送量</span><strong>2(P − 1)B / P</strong><small>P 为 Rank 数，B 为单个 Rank 的输入字节量，各分片等长。</small></div>
          <div class="lab-controls">
            <button class="lab-next" type="button">推进一轮 <span aria-hidden="true">→</span></button>
            <button class="lab-reset" type="button">重置</button>
          </div>
        </div>
      </div>
      <p class="lab-disclosure">教学模型 · 展示 Ring AllReduce 的数据依赖与分片归约顺序。实际通信库可按拓扑和消息大小选择其他算法。</p>`;

    const ring = panel.querySelector('.lab-ring');
    const counter = panel.querySelector('[data-counter]');
    const title = panel.querySelector('.lab-status h4');
    const description = panel.querySelector('.lab-status p');
    const nextButton = panel.querySelector('.lab-next');
    let step;
    let values;
    let complete;
    let received;

    function render() {
      const gathering = step > phaseSteps;
      ring.innerHTML = values.map((chunks, rank) => `
        <div class="lab-rank lab-rank-${rank}">
          <div class="lab-rank-name">RANK <strong>0${rank}</strong></div>
          <div class="lab-chunks">${chunks.map((value, chunk) => `
            <span class="lab-chunk${complete[rank][chunk] ? ' is-complete' : ''}${received[rank] === chunk ? ' is-received' : ''}" role="img"
              aria-label="分片 ${chunkNames[chunk]}，${value}${complete[rank][chunk] ? '，已归约' : ''}">
              <small>${chunkNames[chunk]}</small><b>${value}</b>
            </span>`).join('')}</div>
        </div>`).join('') + ['east', 'south', 'west', 'north'].map((direction, sender) => `
        <span class="lab-link lab-link-${direction}${step ? ' is-active' : ''}"
          title="Rank ${sender} → Rank ${wrap(sender + 1)}" aria-hidden="true"><i></i></span>`).join('');
      counter.textContent = `${step} / ${2 * phaseSteps}`;
      if (!step) {
        title.textContent = '输入分片';
        description.textContent = '每个 Rank 持有四个不同的本地分片。每轮先读旧值、再写入接收结果，四条链路并行推进。';
      } else if (step === 2 * phaseSteps) {
        title.textContent = 'AllReduce 完成';
        description.textContent = '每个 Rank 都持有四个归约结果：A=104，B=108，C=112，D=116。';
      } else if (!gathering) {
        title.textContent = `Reduce-Scatter · ${step}/${phaseSteps}`;
        description.textContent = step === phaseSteps
          ? '每个 Rank 此时独占一个已完成的分片。下一轮起只传播完整结果。'
          : '顺时针发送指定分片。接收方把对端累积值与本地分片相加。';
      } else {
        title.textContent = `All-Gather · ${step - phaseSteps}/${phaseSteps}`;
        description.textContent = '每个 Rank 转发已归约的分片。接收方直接覆盖旧值，每轮补齐一个结果。';
      }
      nextButton.setAttribute('aria-disabled', String(step === 2 * phaseSteps));
    }

    function reset() {
      step = 0;
      values = Array.from({ length: ranks }, (_, rank) =>
        chunkNames.map((_, chunk) => (rank + 1) * 10 + chunk + 1));
      complete = values.map((chunks) => chunks.map(() => false));
      received = [];
      render();
    }

    nextButton.addEventListener('click', () => {
      if (step === 2 * phaseSteps) return;
      const reducing = step < phaseSteps;
      const previous = values;
      received = [];
      values = previous.map((chunks, rank) => {
        const sender = wrap(rank - 1);
        const chunk = reducing ? wrap(sender - step) : wrap(sender + 1 - (step - phaseSteps));
        received[rank] = chunk;
        if (reducing && step === phaseSteps - 1) complete[rank][chunk] = true;
        if (!reducing) complete[rank][chunk] = true;
        return chunks.map((value, index) => {
          if (index !== chunk) return value;
          return previous[sender][chunk] + (reducing ? value : 0);
        });
      });
      step += 1;
      render();
    });
    panel.querySelector('.lab-reset').addEventListener('click', reset);
    reset();
  }

  function mountPipeline() {
    panel.innerHTML = `
      <p class="lab-brief">端侧场景示例 · DMA 暂时没有空槽。关闭下游接收，推进三拍，检查第一个样本是否停在 Pack。恢复接收后，六个样本应按原顺序交付。此例假设数据源能暂停，连续曝光的相机还需独立的入口缓冲或丢帧策略。</p>
      <div class="lab-instrument">
        <div class="lab-display">
          <div class="lab-label"><span>ELASTIC PIPELINE</span><span>3 STAGES · 1 SLOT EACH</span></div>
          <div class="lab-pipe" role="group" aria-label="三个流水级的缓冲状态"></div>
          <div class="lab-output"><span>下游已接收</span><div></div></div>
          <div class="lab-legend"><span><i class="lab-chip-key"></i>V = 有效数据</span><span>R = 本级可接收</span></div>
        </div>
        <div class="lab-readout">
          <div class="lab-label"><span>CLOCK CYCLE</span><span data-counter></span></div>
          <div class="lab-status" aria-live="polite"><h4></h4><p></p></div>
          <label class="lab-switch"><input type="checkbox" checked><span>下游允许接收</span></label>
          <div class="lab-controls">
            <button class="lab-next" type="button">推进一拍 <span aria-hidden="true">→</span></button>
            <button class="lab-reset" type="button">重置</button>
          </div>
        </div>
      </div>
      <p class="lab-disclosure">教学模型 · 数据沿流水级正向传输，READY 反向传播。每拍只在 VALID 与 READY 同时成立时交接。</p>`;

    const pipe = panel.querySelector('.lab-pipe');
    const output = panel.querySelector('.lab-output div');
    const counter = panel.querySelector('[data-counter]');
    const title = panel.querySelector('.lab-status h4');
    const description = panel.querySelector('.lab-status p');
    const accept = panel.querySelector('.lab-switch input');
    const nextButton = panel.querySelector('.lab-next');
    let cycle;
    let slots;
    let delivered;
    let launched;

    function readiness() {
      let downstreamReady = accept.checked;
      const ready = [];
      for (let index = slots.length - 1; index >= 0; index -= 1) {
        ready[index] = slots[index] === null || downstreamReady;
        downstreamReady = ready[index];
      }
      return ready;
    }

    function formatSample(index, sample) {
      if (index !== stages.length - 1) return String(sample.value);
      return `0x${sample.value.toString(16).toUpperCase().padStart(4, '0')}`;
    }

    function render() {
      const ready = readiness();
      pipe.innerHTML = stages.map((stage, index) => {
        const sample = slots[index];
        return `
          <div class="lab-pipe-stage${sample ? ' is-occupied' : ''}${!ready[index] ? ' is-blocked' : ''}">
            <div class="lab-rank-name"><strong>${stage.name}</strong><span>0${index + 1}</span></div>
            <div class="lab-sample">${sample ? `<small>#${sample.id}</small><b>${formatSample(index, sample)}</b>` : '<small>空</small><b>—</b>'}</div>
            <div class="lab-stage-operation">${stage.operation}</div>
            <div class="lab-signals"><span>V ${Number(Boolean(sample))}</span><span>R ${Number(ready[index])}</span></div>
          </div>`;
      }).join('');
      output.innerHTML = delivered.length
        ? delivered.map((sample) => `<span title="${formatSample(stages.length - 1, sample)}">#${sample.id}</span>`).join('')
        : '<span class="lab-empty">—</span>';
      counter.textContent = `T+${cycle}`;
      if (delivered.length === input.length) {
        title.textContent = '流水线已排空';
        description.textContent = '六个样本全部按序交付。重置后可重新观察背压。';
      } else if (!accept.checked) {
        title.textContent = ready[0] ? '下游暂停' : '背压到达入口';
        description.textContent = ready[0]
          ? '空槽仍能接收样本。继续推进，直到三个槽位都被占用。'
          : '三个槽位均被占用，入口停止接收。每个有效样本保持原值，直到下游恢复。';
      } else {
        title.textContent = '下游可接收';
        description.textContent = `已进入 ${launched}/${input.length}，已交付 ${delivered.length}/${input.length}。关闭下游接收后推进时钟，可观察背压向上游传播。`;
      }
      nextButton.setAttribute('aria-disabled', String(delivered.length === input.length));
    }

    function reset() {
      cycle = 0;
      slots = stages.map(() => null);
      delivered = [];
      launched = 0;
      accept.checked = true;
      render();
    }

    accept.addEventListener('change', render);
    nextButton.addEventListener('click', () => {
      if (delivered.length === input.length) return;
      const ready = readiness();
      const tail = slots[slots.length - 1];
      const head = launched < input.length ? { id: launched + 1, value: input[launched] } : null;
      if (tail && accept.checked) delivered.push(tail);
      slots = slots.map((resident, index) => {
        if (!ready[index]) return resident;
        const incoming = index ? slots[index - 1] : head;
        if (!incoming) return null;
        return { id: incoming.id, value: stages[index].process(incoming) };
      });
      if (head && ready[0]) launched += 1;
      cycle += 1;
      render();
    });
    panel.querySelector('.lab-reset').addEventListener('click', reset);
    reset();
  }

  ncclButton.addEventListener('click', () => selectLab('nccl'));
  fpgaButton.addEventListener('click', () => selectLab('fpga'));
  selectLab(ncclButton.getAttribute('aria-pressed') === 'false' &&
    fpgaButton.getAttribute('aria-pressed') === 'true' ? 'fpga' : 'nccl');
})();
