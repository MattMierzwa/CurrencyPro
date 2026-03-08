class CurrencyConverter {
    constructor() {
        // Sua API key - NÃO ESQUEÇA DE SUBSTITUIR!
        this.apiKey = '692f302e11db94f0db346543'; // Substitua pela sua chave real
        this.baseUrl = 'https://v6.exchangerate-api.com/v6/';
        this.currencies = [];
        this.exchangeRates = {};
        this.history = [];
        this.chart = null;
        this.isLoading = false;
        this.retryCount = 0;
        this.maxRetries = 3;
        
        // Inicializar quando o DOM estiver pronto
        document.addEventListener('DOMContentLoaded', () => {
            this.init();
        });
    }

    async init() {
        this.loadDOM();
        this.setupEventListeners();
        this.loadHistory();
        
        // Mostrar loading inicial
        this.showLoading(true);
        
        // Tentar carregar dados
        const success = await this.loadInitialData();
        
        if (success) {
            this.setupQuickConversions();
            this.setupChart();
            this.startAutoUpdate();
        }
        
        this.showLoading(false);
    }

    loadDOM() {
        this.amountInput = document.getElementById('amount');
        this.fromSelect = document.getElementById('fromCurrency');
        this.toSelect = document.getElementById('toCurrency');
        this.swapBtn = document.getElementById('swapCurrencies');
        this.convertBtn = document.getElementById('convertBtn');
        this.resultArea = document.getElementById('resultArea');
        this.resultValue = document.getElementById('resultValue');
        this.resultRate = document.getElementById('resultRate');
        this.historyList = document.getElementById('historyList');
        this.clearHistoryBtn = document.getElementById('clearHistory');
        this.lastUpdateSpan = document.getElementById('lastUpdate');
        this.chartPeriod = document.getElementById('chartPeriod');
        
        // Elementos das taxas
        this.usdbrl = document.getElementById('usdbrl');
        this.eurbrl = document.getElementById('eurbrl');
        this.gbpbrl = document.getElementById('gbpbrl');
        this.btcbrl = document.getElementById('btcbrl');
        
        // Verificar se todos os elementos foram encontrados
        if (!this.amountInput) {
            console.error('Erro: Elementos DOM não encontrados');
        }
    }

    showLoading(show) {
        this.isLoading = show;
        if (show) {
            // Desabilitar botões e mostrar loading
            if (this.convertBtn) {
                this.convertBtn.disabled = true;
                this.convertBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Carregando...';
            }
            
            // Mostrar loading nas taxas
            const rateValues = [this.usdbrl, this.eurbrl, this.gbpbrl, this.btcbrl];
            rateValues.forEach(el => {
                if (el) el.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            });
        } else {
            // Habilitar botões
            if (this.convertBtn) {
                this.convertBtn.disabled = false;
                this.convertBtn.innerHTML = '<i class="fas fa-calculator"></i> Converter';
            }
        }
    }

    async loadInitialData() {
        try {
            // Carregar moedas primeiro
            const currenciesLoaded = await this.fetchCurrencies();
            if (!currenciesLoaded) {
                this.showNotification('Erro ao carregar lista de moedas', 'error');
                return false;
            }

            // Carregar taxas de câmbio
            const ratesLoaded = await this.fetchExchangeRates();
            if (!ratesLoaded) {
                this.showNotification('Erro ao carregar taxas de câmbio', 'error');
                return false;
            }

            // Popular selects com as moedas
            this.populateCurrencySelects();
            
            return true;
        } catch (error) {
            console.error('Erro na inicialização:', error);
            this.showNotification('Erro ao conectar com a API', 'error');
            return false;
        }
    }

    setupEventListeners() {
        if (this.convertBtn) {
            this.convertBtn.addEventListener('click', () => this.convert());
        }
        
        if (this.swapBtn) {
            this.swapBtn.addEventListener('click', () => this.swapCurrencies());
        }
        
        if (this.amountInput) {
            this.amountInput.addEventListener('keyup', (e) => {
                if (e.key === 'Enter') this.convert();
            });
        }
        
        if (this.clearHistoryBtn) {
            this.clearHistoryBtn.addEventListener('click', () => this.clearHistory());
        }
        
        if (this.chartPeriod) {
            this.chartPeriod.addEventListener('change', () => this.updateChart());
        }
        
        // Debounce para input
        if (this.amountInput) {
            this.amountInput.addEventListener('input', this.debounce(() => {
                if (this.fromSelect.value && this.toSelect.value) {
                    this.convert();
                }
            }, 800));
        }
    }

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    async fetchCurrencies() {
        try {
            console.log('Buscando moedas...');
            const response = await fetch(`${this.baseUrl}${this.apiKey}/codes`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            console.log('Resposta da API (moedas):', data);
            
            if (data.result === 'success') {
                this.currencies = data.supported_codes.map(([code, name]) => ({
                    code,
                    name
                }));
                console.log(`${this.currencies.length} moedas carregadas`);
                return true;
            } else {
                console.error('Erro na resposta da API:', data);
                if (data['error-type'] === 'invalid-key') {
                    this.showNotification('API Key inválida! Verifique sua chave.', 'error');
                }
                return false;
            }
        } catch (error) {
            console.error('Erro ao buscar moedas:', error);
            return false;
        }
    }

    async fetchExchangeRates() {
        try {
            console.log('Buscando taxas de câmbio...');
            const response = await fetch(`${this.baseUrl}${this.apiKey}/latest/USD`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            console.log('Resposta da API (taxas):', data);
            
            if (data.result === 'success') {
                this.exchangeRates = data.conversion_rates;
                this.updateLastUpdate(data.time_last_update_utc);
                this.updateExchangeRatesDisplay();
                return true;
            } else {
                console.error('Erro na resposta da API:', data);
                return false;
            }
        } catch (error) {
            console.error('Erro ao buscar taxas:', error);
            return false;
        }
    }

    populateCurrencySelects() {
        if (!this.fromSelect || !this.toSelect) return;
        
        if (this.currencies.length === 0) {
            // Dados de fallback caso a API falhe
            this.currencies = [
                { code: 'USD', name: 'Dólar Americano' },
                { code: 'BRL', name: 'Real Brasileiro' },
                { code: 'EUR', name: 'Euro' },
                { code: 'GBP', name: 'Libra Esterlina' },
                { code: 'JPY', name: 'Iene Japonês' },
                { code: 'CAD', name: 'Dólar Canadense' },
                { code: 'AUD', name: 'Dólar Australiano' },
                { code: 'CHF', name: 'Franco Suíço' },
                { code: 'CNY', name: 'Yuan Chinês' }
            ];
        }

        const popularCurrencies = ['USD', 'EUR', 'GBP', 'JPY', 'BRL', 'CAD', 'AUD', 'CHF', 'CNY'];
        
        // Ordenar moedas
        const sortedCurrencies = [...this.currencies].sort((a, b) => {
            const aPopular = popularCurrencies.includes(a.code);
            const bPopular = popularCurrencies.includes(b.code);
            
            if (aPopular && !bPopular) return -1;
            if (!aPopular && bPopular) return 1;
            return a.code.localeCompare(b.code);
        });

        const options = sortedCurrencies.map(currency => 
            `<option value="${currency.code}">${currency.code} - ${currency.name}</option>`
        ).join('');

        this.fromSelect.innerHTML = options;
        this.toSelect.innerHTML = options;

        // Set default values
        this.fromSelect.value = 'USD';
        this.toSelect.value = 'BRL';
        
        console.log('Selects populados com sucesso');
    }

    async convert() {
        if (this.isLoading) return;
        
        const amount = parseFloat(this.amountInput?.value) || 1;
        const from = this.fromSelect?.value;
        const to = this.toSelect?.value;

        if (!amount || amount <= 0) {
            this.showNotification('Digite um valor válido', 'warning');
            return;
        }

        if (!from || !to) {
            this.showNotification('Selecione as moedas', 'warning');
            return;
        }

        try {
            this.isLoading = true;
            if (this.convertBtn) {
                this.convertBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Convertendo...';
                this.convertBtn.disabled = true;
            }

            const response = await fetch(`${this.baseUrl}${this.apiKey}/pair/${from}/${to}/${amount}`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();

            if (data.result === 'success') {
                this.displayResult(data);
                this.addToHistory({
                    from,
                    to,
                    amount,
                    result: data.conversion_result,
                    rate: data.conversion_rate,
                    date: new Date().toISOString()
                });
            }
        } catch (error) {
            console.error('Erro na conversão:', error);
            this.showNotification('Erro ao realizar conversão', 'error');
        } finally {
            this.isLoading = false;
            if (this.convertBtn) {
                this.convertBtn.innerHTML = '<i class="fas fa-calculator"></i> Converter';
                this.convertBtn.disabled = false;
            }
        }
    }

    displayResult(data) {
        if (!this.resultValue || !this.resultRate || !this.resultArea) return;
        
        const { conversion_result, conversion_rate, base_code, target_code } = data;
        
        this.resultValue.innerHTML = this.formatCurrency(conversion_result, target_code);
        this.resultRate.innerHTML = `1 ${base_code} = ${conversion_rate.toFixed(4)} ${target_code}`;
        this.resultArea.style.display = 'block';
    }

    formatCurrency(value, currency) {
        try {
            return new Intl.NumberFormat('pt-BR', {
                style: 'currency',
                currency: currency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(value);
        } catch (error) {
            // Fallback se o formato de moeda não for suportado
            return `${currency} ${value.toFixed(2)}`;
        }
    }

    swapCurrencies() {
        if (!this.fromSelect || !this.toSelect) return;
        
        const fromValue = this.fromSelect.value;
        const toValue = this.toSelect.value;
        
        this.fromSelect.value = toValue;
        this.toSelect.value = fromValue;
        
        this.convert();
    }

    updateExchangeRatesDisplay() {
        if (!this.exchangeRates) return;
        
        const rateElements = {
            usdbrl: this.usdbrl,
            eurbrl: this.eurbrl,
            gbpbrl: this.gbpbrl,
            btcbrl: this.btcbrl
        };
        
        // USD/BRL
        if (rateElements.usdbrl && this.exchangeRates.BRL) {
            rateElements.usdbrl.textContent = this.formatCurrency(this.exchangeRates.BRL, 'BRL');
        }
        
        // EUR/BRL
        if (rateElements.eurbrl && this.exchangeRates.EUR && this.exchangeRates.BRL) {
            const eurToBrl = this.exchangeRates.BRL / this.exchangeRates.EUR;
            rateElements.eurbrl.textContent = this.formatCurrency(eurToBrl, 'BRL');
        }
        
        // GBP/BRL
        if (rateElements.gbpbrl && this.exchangeRates.GBP && this.exchangeRates.BRL) {
            const gbpToBrl = this.exchangeRates.BRL / this.exchangeRates.GBP;
            rateElements.gbpbrl.textContent = this.formatCurrency(gbpToBrl, 'BRL');
        }
        
        // BTC/BRL
        if (rateElements.btcbrl && this.exchangeRates.BTC && this.exchangeRates.BRL) {
            const btcToBrl = this.exchangeRates.BRL / this.exchangeRates.BTC;
            rateElements.btcbrl.textContent = this.formatCurrency(btcToBrl, 'BRL');
        }
    }

    updateLastUpdate(timestamp) {
        if (!this.lastUpdateSpan) return;
        
        try {
            const date = new Date(timestamp);
            this.lastUpdateSpan.innerHTML = `<i class="far fa-clock"></i> Última atualização: ${date.toLocaleString('pt-BR')}`;
        } catch (error) {
            this.lastUpdateSpan.innerHTML = `<i class="far fa-clock"></i> Última atualização: ${new Date().toLocaleString('pt-BR')}`;
        }
    }

    // Histórico
    loadHistory() {
        try {
            const saved = localStorage.getItem('conversionHistory');
            this.history = saved ? JSON.parse(saved) : [];
            this.renderHistory();
        } catch (error) {
            console.error('Erro ao carregar histórico:', error);
            this.history = [];
        }
    }

    saveHistory() {
        try {
            localStorage.setItem('conversionHistory', JSON.stringify(this.history));
        } catch (error) {
            console.error('Erro ao salvar histórico:', error);
        }
    }

    addToHistory(conversion) {
        this.history.unshift(conversion);
        
        if (this.history.length > 50) {
            this.history.pop();
        }
        
        this.saveHistory();
        this.renderHistory();
    }

    renderHistory() {
        if (!this.historyList) return;
        
        if (this.history.length === 0) {
            this.historyList.innerHTML = '<div class="empty-history">Nenhuma conversão recente</div>';
            return;
        }

        this.historyList.innerHTML = this.history.map((item, index) => `
            <div class="history-item" data-index="${index}">
                <div class="history-info">
                    <span class="history-conversion">
                        ${this.formatCurrency(item.amount, item.from)} → ${this.formatCurrency(item.result, item.to)}
                    </span>
                    <span class="history-date">
                        ${new Date(item.date).toLocaleString('pt-BR')}
                    </span>
                    <span class="history-rate">
                        Taxa: 1 ${item.from} = ${item.rate.toFixed(4)} ${item.to}
                    </span>
                </div>
                <button class="history-delete" onclick="converter.removeFromHistory(${index})">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `).join('');
    }

    removeFromHistory(index) {
        this.history.splice(index, 1);
        this.saveHistory();
        this.renderHistory();
    }

    clearHistory() {
        if (confirm('Tem certeza que deseja limpar todo o histórico?')) {
            this.history = [];
            this.saveHistory();
            this.renderHistory();
        }
    }

    // Conversões Rápidas
    setupQuickConversions() {
        const quickGrid = document.getElementById('quickConversions');
        if (!quickGrid) return;
        
        const quickPairs = [
            { from: 'USD', to: 'BRL' },
            { from: 'EUR', to: 'BRL' },
            { from: 'GBP', to: 'BRL' },
            { from: 'USD', to: 'EUR' },
            { from: 'BTC', to: 'USD' },
            { from: 'BRL', to: 'USD' }
        ];

        quickGrid.innerHTML = quickPairs.map(pair => `
            <div class="quick-item" onclick="converter.quickConvert('${pair.from}', '${pair.to}')">
                <div class="quick-pair">${pair.from}/${pair.to}</div>
                <div class="quick-value" id="quick-${pair.from}-${pair.to}">---</div>
            </div>
        `).join('');

        this.updateQuickConversions();
    }

    async updateQuickConversions() {
        const quickPairs = [
            { from: 'USD', to: 'BRL' },
            { from: 'EUR', to: 'BRL' },
            { from: 'GBP', to: 'BRL' },
            { from: 'USD', to: 'EUR' },
            { from: 'BTC', to: 'USD' },
            { from: 'BRL', to: 'USD' }
        ];

        for (const pair of quickPairs) {
            try {
                const response = await fetch(`${this.baseUrl}${this.apiKey}/pair/${pair.from}/${pair.to}`);
                
                if (!response.ok) continue;
                
                const data = await response.json();
                
                if (data.result === 'success') {
                    const element = document.getElementById(`quick-${pair.from}-${pair.to}`);
                    if (element) {
                        element.textContent = data.conversion_rate.toFixed(4);
                    }
                }
            } catch (error) {
                console.error(`Erro ao buscar par ${pair.from}/${pair.to}:`, error);
            }
        }
    }

    quickConvert(from, to) {
        if (!this.fromSelect || !this.toSelect) return;
        
        this.fromSelect.value = from;
        this.toSelect.value = to;
        this.convert();
    }

    // Gráfico
    async setupChart() {
        const canvas = document.getElementById('currencyChart');
        if (!canvas) return;
        
        try {
            const ctx = canvas.getContext('2d');
            
            this.chart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: [],
                    datasets: [{
                        label: 'Taxa de Câmbio',
                        data: [],
                        borderColor: '#4361ee',
                        backgroundColor: 'rgba(67, 97, 238, 0.1)',
                        borderWidth: 2,
                        fill: true,
                        tension: 0.4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    return `Taxa: ${context.parsed.y.toFixed(4)}`;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: false,
                            ticks: {
                                callback: function(value) {
                                    return value.toFixed(4);
                                }
                            }
                        }
                    }
                }
            });

            await this.updateChart();
        } catch (error) {
            console.error('Erro ao configurar gráfico:', error);
        }
    }

    async updateChart() {
        if (!this.chart) return;
        
        const from = this.fromSelect?.value || 'USD';
        const to = this.toSelect?.value || 'BRL';
        const days = parseInt(this.chartPeriod?.value) || 30;

        try {
            // Dados simulados para o gráfico (já que a API gratuita não tem histórico)
            const labels = [];
            const data = [];
            const today = new Date();
            
            for (let i = days; i >= 0; i--) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                labels.push(date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
                
                // Simular variação de câmbio
                const baseRate = this.exchangeRates?.[to] || 5;
                const variation = (Math.random() - 0.5) * 0.2;
                data.push(baseRate + variation);
            }

            this.chart.data.labels = labels;
            this.chart.data.datasets[0].data = data;
            this.chart.data.datasets[0].label = `${from}/${to} - Últimos ${days} dias`;
            this.chart.update();
        } catch (error) {
            console.error('Erro ao atualizar gráfico:', error);
        }
    }

    startAutoUpdate() {
        // Atualizar a cada 30 minutos
        setInterval(async () => {
            await this.fetchExchangeRates();
            await this.updateQuickConversions();
        }, 1800000);
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        
        const icons = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };
        
        const colors = {
            success: '#4cc9f0',
            error: '#f72585',
            warning: '#f8961e',
            info: '#4361ee'
        };

        notification.innerHTML = `
            <i class="fas ${icons[type] || icons.info}"></i>
            <span>${message}</span>
        `;

        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 25px;
            background: ${colors[type] || colors.info};
            color: white;
            border-radius: 8px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.3);
            z-index: 1000;
            animation: slideIn 0.3s ease;
            display: flex;
            align-items: center;
            gap: 10px;
        `;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

// Inicializar aplicação
const converter = new CurrencyConverter();

// Adicionar estilos de animação se não existirem
if (!document.querySelector('#notification-styles')) {
    const style = document.createElement('style');
    style.id = 'notification-styles';
    style.textContent = `
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        
        @keyframes slideOut {
            from { transform: translateX(0); opacity: 1; }
            to { transform: translateX(100%); opacity: 0; }
        }
        
        .notification {
            font-family: 'Segoe UI', sans-serif;
            font-size: 14px;
            font-weight: 500;
        }
    `;
    document.head.appendChild(style);
}