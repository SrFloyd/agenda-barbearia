(() => {
  const $ = (id) => document.getElementById(id);
  const menuToggle = $('menuToggle');
  const nav = $('nav');
  if (menuToggle && nav) {
    menuToggle.addEventListener('click', () => nav.classList.toggle('open'));
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
  }
  $('year').textContent = new Date().getFullYear();

  const SERVICES = {
    'corte-degrade': { name: 'Corte degradê', price: 25, duration: 20 },
    'corte-social': { name: 'Corte social', price: 25, duration: 20 },
    'corte-tesoura': { name: 'Corte todo na tesoura', price: 25, duration: 30 },
    'barba': { name: 'Barba', price: 15, duration: 10 },
    'sobrancelha': { name: 'Sobrancelha', price: 5, duration: 10 },
    'pezinho': { name: 'Pezinho', price: 5, duration: 10 },
    'bigode': { name: 'Bigode', price: 5, duration: 10 },
    'pigmentacao': { name: 'Pigmentação + corte', price: 50, duration: 60 },
    'luzes': { name: 'Luzes + corte', price: 80, duration: 70 },
    'reflexo': { name: 'Reflexo + corte', price: 85, duration: 70 },
    'progressiva': { name: 'Progressiva + corte', price: 80, duration: 60 },
    'nevou': { name: 'Nevou + corte', price: 95, duration: 80 },
    'desondulacao': { name: 'Desondulação + corte', price: 50, duration: 60 },
    'combo-corte-barba-sobrancelha': { name: 'Corte + barba + sobrancelha', price: 40, duration: 40 },
    'combo-desondulacao-sobrancelhas': { name: 'Corte + desondulação e sobrancelhas', price: 50, duration: 70 }
  };
  const form = $('bookingForm');
  const serviceInput = $('service');
  const dateInput = $('date');
  const timeInput = $('time');
  const message = $('availabilityMessage');
  const submit = $('bookingSubmit');
  const result = $('bookingResult');
  const endpoint = (window.BARBOSA_AGENDA_URL || '').trim();
  const endpointReady = /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(endpoint);
  let booked = [];
  let availabilityRequest = 0;
  let sending = false;

  function localDateString() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  dateInput.min = localDateString();

  function minutes(hhmm) {
    const [h,m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }
  function clock(mins) {
    return `${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;
  }
  function overlaps(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
  }
  function setMessage(text, isError=false) {
    message.textContent = text;
    message.classList.toggle('error', isError);
  }
  function resetTimes(text) {
    timeInput.innerHTML = '';
    const option = document.createElement('option');
    option.value = '';
    option.textContent = text;
    timeInput.appendChild(option);
    timeInput.disabled = true;
    submit.disabled = true;
  }
  function updateDuration() {
    const svc = SERVICES[serviceInput.value];
    $('serviceDuration').textContent = svc ? `Duração prevista: ${svc.duration} minutos. O sistema bloqueará esse período na agenda.` : 'A duração do atendimento será exibida após escolher o serviço.';
  }
  function renderSlots() {
    const svc = SERVICES[serviceInput.value];
    if (!svc || !dateInput.value) return resetTimes('Escolha primeiro o serviço e o dia');
    const now = new Date();
    const today = localDateString();
    const currentMinute = now.getHours()*60 + now.getMinutes();
    const windows = [[480,690],[780,1140]]; // 08:00–11:30 e 13:00–19:00
    const available = [];
    windows.forEach(([open,close]) => {
      for (let start=open; start + svc.duration <= close; start += 10) {
        if (dateInput.value === today && start <= currentMinute) continue;
        const end = start + svc.duration;
        const conflict = booked.some(b => overlaps(start, end, minutes(b.start), minutes(b.end)));
        if (!conflict) available.push(start);
      }
    });
    timeInput.innerHTML = '';
    if (!available.length) {
      resetTimes('Nenhum horário disponível neste dia');
      setMessage('Não há horários livres para esse serviço nesta data. Escolha outro dia.');
      return;
    }
    const first = document.createElement('option');
    first.value = '';
    first.textContent = 'Selecione um horário disponível';
    timeInput.appendChild(first);
    available.forEach(start => {
      const option = document.createElement('option');
      option.value = clock(start);
      option.textContent = `${clock(start)} — término ${clock(start+svc.duration)}`;
      timeInput.appendChild(option);
    });
    timeInput.disabled = false;
    submit.disabled = true;
    setMessage(`${available.length} opção(ões) disponível(is). Os horários são atualizados a partir da agenda compartilhada.`);
  }
  function loadAvailability() {
    availabilityRequest++;
    updateDuration();
    result.hidden = true;
    if (!serviceInput.value || !dateInput.value) {
      resetTimes('Escolha primeiro o serviço e o dia');
      setMessage('Selecione o serviço e o dia para consultar a agenda.');
      return;
    }
    if (!endpointReady) {
      resetTimes('Agenda ainda não configurada');
      setMessage('A agenda ainda precisa ser conectada ao Google Sheets. Finalize a configuração indicada no arquivo LEIA-ME.', true);
      return;
    }
    const request = ++availabilityRequest;
    resetTimes('Consultando horários...');
    setMessage('Consultando a agenda...');
    const old = document.getElementById('barbosaAvailabilityScript');
    if (old) old.remove();
    const script = document.createElement('script');
    script.id = 'barbosaAvailabilityScript';
    window.barbosaAvailabilityCallback = (data) => {
      if (request !== availabilityRequest) return;
      script.remove();
      if (!data || !data.ok) {
        resetTimes('Não foi possível carregar a agenda');
        setMessage((data && data.message) || 'Falha ao consultar a agenda. Tente novamente.', true);
        return;
      }
      booked = Array.isArray(data.bookings) ? data.bookings : [];
      renderSlots();
    };
    script.onerror = () => {
      if (request !== availabilityRequest) return;
      script.remove();
      resetTimes('Erro ao consultar agenda');
      setMessage('Não foi possível acessar o Google Sheets. Confira a URL e as permissões da implantação.', true);
    };
    script.src = `${endpoint}?action=availability&date=${encodeURIComponent(dateInput.value)}&callback=barbosaAvailabilityCallback&_=${Date.now()}`;
    document.head.appendChild(script);
  }
  serviceInput.addEventListener('change', loadAvailability);
  dateInput.addEventListener('change', loadAvailability);
  timeInput.addEventListener('change', () => { submit.disabled = !timeInput.value || sending; });

  function showResult(text, isError=false, bookingData=null) {
    result.hidden = false;
    result.classList.toggle('error', isError);
    result.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = text;
    result.appendChild(p);
    if (!isError && bookingData) {
      const a = document.createElement('a');
      const msg = `Olá! Acabei de agendar na Barbearia Barbosa.\nNome: ${bookingData.name}\nServiço: ${bookingData.service}\nData: ${bookingData.date}\nHorário: ${bookingData.time}`;
      a.href = `https://wa.me/558881570522?text=${encodeURIComponent(msg)}`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Avisar a barbearia pelo WhatsApp';
      result.appendChild(a);
    }
  }

  window.addEventListener('message', (event) => {
    const iframe = document.getElementById('barbosaBookingFrame');
    if (!iframe || event.source !== iframe.contentWindow) return;
    if (!(event.origin === 'https://script.google.com' || event.origin.endsWith('.googleusercontent.com'))) return;
    const msg = event.data;
    if (!msg || msg.type !== 'barbosa-booking-result') return;
    sending = false;
    submit.disabled = !timeInput.value;
    const data = msg.data || {};
    if (data.ok) {
      const svc = SERVICES[serviceInput.value];
      showResult(`Agendamento confirmado! ${data.date} às ${data.start}. Serviço: ${data.service}. A reserva já foi registrada na agenda.`, false, {
        name: $('clientName').value.trim(), service: svc ? svc.name : data.service, date: data.date, time: data.start
      });
      booked.push({start: data.start, end: data.end});
      renderSlots();
      form.reset();
      dateInput.min = localDateString();
      resetTimes('Escolha primeiro o serviço e o dia');
      updateDuration();
      setMessage('Reserva concluída. Escolha outro serviço ou dia se desejar fazer novo agendamento.');
    } else {
      showResult(data.message || 'Não foi possível confirmar o horário. Atualize a agenda e tente novamente.', true);
      loadAvailability();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!endpointReady) {
      showResult('A agenda ainda não foi conectada ao Google Sheets. Siga a configuração do arquivo LEIA-ME.', true);
      return;
    }
    const name = $('clientName').value.trim();
    const serviceKey = serviceInput.value;
    const date = dateInput.value;
    const start = timeInput.value;
    const notes = $('notes').value.trim();
    if (!name || !SERVICES[serviceKey] || !date || !start) return;
    sending = true;
    submit.disabled = true;
    showResult('Enviando sua reserva e verificando novamente se o horário continua livre...');
    let iframe = document.getElementById('barbosaBookingFrame');
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.name = 'barbosaBookingFrame';
      iframe.id = 'barbosaBookingFrame';
      iframe.hidden = true;
      document.body.appendChild(iframe);
    }
    const postForm = document.createElement('form');
    postForm.method = 'POST';
    postForm.action = endpoint;
    postForm.target = 'barbosaBookingFrame';
    postForm.acceptCharset = 'UTF-8';
    const values = { action: 'book', name, service: serviceKey, date, start, notes, website: '' };
    Object.entries(values).forEach(([key,value]) => {
      const input = document.createElement('input');
      input.type = 'hidden'; input.name = key; input.value = value;
      postForm.appendChild(input);
    });
    document.body.appendChild(postForm);
    postForm.submit();
    postForm.remove();
    window.setTimeout(() => {
      if (sending) {
        sending = false;
        submit.disabled = !timeInput.value;
        showResult('A resposta demorou mais que o esperado. Confira a agenda antes de tentar novamente para evitar duplicidade.', true);
        loadAvailability();
      }
    }, 35000);
  });

  if (!endpointReady) {
    resetTimes('Agenda ainda não configurada');
    setMessage('O calendário automático será ativado após colar a URL do Google Apps Script em config.js.', true);
  }
})();
