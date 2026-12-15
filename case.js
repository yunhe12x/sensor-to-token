// These examples use constructed inputs. They do not estimate measured project latency.
(() => {
  const byId = id => document.getElementById(id);
  const setText = (id, text) => { byId(id).textContent = text; };
  function connect(group, action) {
    const buttons = Array.from(byId(group).querySelectorAll('button'));
    function select(choice) {
      for (const btn of buttons) btn.setAttribute('aria-pressed', String(btn === choice));
      action(choice, buttons.indexOf(choice));
    }
    for (const btn of buttons) btn.addEventListener('click', () => select(btn));
    select(buttons.find(btn => btn.getAttribute('aria-pressed') === 'true'));
  }

  const wrist = byId('wrist');
  const rows = document.querySelectorAll('.frame-table tbody tr');
  const captureTimes = [0, -16, 2, 1];
  const batchStart = 3, waitUntil = 12, modelTime = 8;
  const maxSpread = 3, maxAge = 18;
  let match;
  function align() {
    const arrival = wrist.valueAsNumber;
    const useCurrent = arrival <= batchStart || match === 'window';
    const timedOut = useCurrent && arrival > waitUntil;
    const positions = timedOut ? [] : [0, useCurrent ? 2 : 1, 3];
    setText('arrival', arrival + ' ms');
    setText('wrist-value', arrival);
    rows.forEach((row, i) => {
      const selected = positions.includes(i);
      row.classList.toggle('picked', selected);
      row.lastElementChild.textContent = selected ? '选入' : '—';
    });
    if (timedOut) {
      setText('age', '—');
      setText('spread', '—');
      setText('alignment-title', '到时仍未配对');
      setText('alignment-reason', '到 t = 12 ms 时，只收到前一帧。它超出对齐窗口，本次跳过推理。将这次计入缺帧统计，不能把它当成一次零延迟的成功请求。');
      return;
    }
    const selectedTimes = positions.map(i => captureTimes[i]);
    const oldest = Math.min(...selectedTimes);
    const spread = Math.max(...selectedTimes) - oldest;
    const ready = useCurrent ? Math.max(arrival, batchStart) : batchStart;
    const age = ready + modelTime - oldest;
    const result = spread > maxSpread
      ? ['抓到了上一帧', '顶视图已到，当前腕部帧还在路上。直接取最新收到的腕部数据会把两个动作时刻配到一起。']
      : age > maxAge
        ? ['对齐成功，输出已经过期', '组内时差在 3 ms 以内，但等待已经挤占了后续推理预算。若输入持续迟到，需排查传输队列，或提前跳过不可能按时返回的批次。']
        : ['观测对齐，按时交付', '三路观测在同一个时间窗口内，最旧一条在输出时也未超过 18 ms 的预算。'];
    setText('spread', spread + ' ms');
    setText('age', age + ' ms');
    setText('alignment-title', result[0]);
    setText('alignment-reason', 't = ' + ready + ' ms 组批，t = ' + (ready + modelTime) + ' ms 输出。' + result[1]);
  }
  connect('pair-select', btn => { match = btn.dataset.match; align(); });
  wrist.addEventListener('input', align);

  const handoff = [
    ['等待写入完成', '等待空槽', '第 42 帧只有部分行写完。即使描述符已经给出地址和步幅，编码器此时读到的也可能是两帧拼在一起的数据。'],
    ['等待写入可见', '等待空槽', '这里假设写完成通知只表示 DMA 已结束。核对槽位与序号，按平台要求建立可见性和流依赖后，再启动视觉编码器。'],
    ['可以读取', '等待消费完成', '只要视觉编码器或其他消费者还在读，就不能写入第 43 帧。流上的工作提交成功，仍要等实际消费完成。'],
    ['本帧已释放', '可申请复用', '全部读者退出且释放信号已确认，生产者可取得槽位并递增序号。迟到的第 42 帧通知不能释放已交给第 43 帧的槽位。'],
  ];
  connect('slot-steps', (_, step) => {
    const [gpu, dma, explanation] = handoff[step];
    setText('gpu-read', gpu);
    setText('dma-write', dma);
    setText('handoff-check', explanation);
  });

  const memory = Array.from(document.querySelectorAll('.matrix.memory b'), cell => Number(cell.textContent));
  connect('pitch-select', button => {
    const pitch = Number(button.dataset.pitch);
    let errors = 0;
    const pixels = [];
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) {
        const pixel = document.createElement('b');
        const offset = y * pitch + x;
        pixel.textContent = memory[offset];
        const wrong = memory[offset] !== memory[4 * y + x];
        if (wrong) {
          pixel.className = 'mismatch';
          errors++;
        }
        pixel.setAttribute('aria-label', '偏移 ' + offset + '，像素值 ' + memory[offset] + (wrong ? '，不符' : '，相符'));
        pixels.push(pixel);
      }
    }
    byId('decoded').replaceChildren(...pixels);
    setText('bad-pixels', errors + ' / 9 个像素不符');
    setText('pitch-check', errors
      ? '第二行的首像素应该在偏移 4，步幅取 3 时先读到填充字节。第一行仍然全对，只查首行会漏掉这次错误。'
      : '按描述符跨 4 字节取下一行。三行分别从偏移 0、4、8 开始，逐元素对照全部一致。');
  });

  function openNote() {
    const node = document.getElementById(location.hash.slice(1));
    if (node?.matches('details.note-item')) node.open = true;
  }
  addEventListener('hashchange', openNote);
  openNote();
})();
