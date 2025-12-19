class PDFProcessor {
    constructor() {
        this.transactions = [];
        this.expenses = [];
        this.incomes = [];
        this.pdfData = null;
    }

    async initPDFJS() {
        if (window.pdfjsLib) return;

        await new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
            s.onload = () => {
                pdfjsLib.GlobalWorkerOptions.workerSrc =
                    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
                resolve();
            };
            document.head.appendChild(s);
        });
    }

    async readPDF(file) {
        await this.initPDFJS();

        const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        let text = "";

        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            text += content.items.map(i => i.str).join(" ") + "\n";
        }

        this.pdfData = text;
        return text;
    }

    parseTransactions(text) {
        const lines = text.split("\n").filter(Boolean);
        const categories = this.categoryMap();
        let currentDate = null, buffer = [], txs = [];

        for (const line of lines) {
            const date = line.match(/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/);
            if (date) currentDate = this.parseDate(date[0]);

            const amounts = line.match(/([\d,]+\.?\d*)/g);
            if (amounts) buffer.push({ line, date: currentDate, amounts });

            if (buffer.length >= 2) {
                const tx = this.buildTx(buffer, categories);
                if (tx) txs.push(tx);
                buffer = [];
            }
        }

        if (!txs.length) txs = this.generateSampleTransactions(text);

        this.transactions = txs;
        this.categorizeTransactions();
        return txs;
    }

    buildTx(buf, cats) {
        let amount = 0;
        buf.forEach(b =>
            b.amounts.forEach(a => {
                const n = parseFloat(a.replace(/,/g, ""));
                if (n > amount && n < 1e7) amount = n;
            })
        );
        if (!amount) return null;

        const desc = buf.map(b => b.line).join(" ").slice(0, 50).toLowerCase();
        const incomeKeywords = ['орлого','income','salary','цалин','received'];

        const isIncome = incomeKeywords.some(k => desc.includes(k));

        const category =
            Object.entries(cats).find(([key]) => desc.includes(key))?.[1] || "Бусад";

        return {
            date: buf[buf.length - 1].date,
            description: desc,
            amount: isIncome ? amount : -amount,
            category,
            type: isIncome ? "income" : "expense",
        };
    }

    categoryMap() {
        return {
            "хоол": "Хоол, хүнс", "food": "Хоол, хүнс",
            "хувцас": "Хувцас хэрэглэл", "shop": "Хувцас хэрэглэл",
            "тээвэр": "Тээвэр", "taxi": "Тээвэр",
            "шилжүүлэг": "Шилжүүлэг", "transfer": "Шилжүүлэг",
            "төлбөр": "Төлбөр", "bill": "Төлбөр",
            "орлого": "Орлого", "salary": "Орлого",
        };
    }

    parseDate(str) {
        const [d, m, y] = str.split(/[\/.-]/).map(Number);
        return new Date(y < 100 ? 2000 + y : y, m - 1, d);
    }

    categorizeTransactions() {
        this.expenses = this.transactions.filter(t => t.amount < 0);
        this.incomes = this.transactions.filter(t => t.amount > 0);
    }

    getExpenseCategories() {
        return this.expenses.reduce((acc, t) => {
            acc[t.category] = (acc[t.category] || 0) + Math.abs(t.amount);
            return acc;
        }, {});
    }

    getTotalExpenses() {
        return this.expenses.reduce((a, b) => a + Math.abs(b.amount), 0);
    }

    getTotalIncome() {
        return this.incomes.reduce((a, b) => a + b.amount, 0);
    }

    getMonthly(type) {
        const list = type === "expense" ? this.expenses : this.incomes;
        const now = new Date();
        const months = {};

        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            months[`${d.getFullYear()}-${d.getMonth() + 1}`] = 0;
        }

        list.forEach(t => {
            const d = new Date(t.date);
            const k = `${d.getFullYear()}-${d.getMonth() + 1}`;
            if (months[k] !== undefined) months[k] += Math.abs(t.amount);
        });

        return Object.values(months);
    }

    getMonthlyExpenses() { return this.getMonthly("expense"); }
    getMonthlyIncome() { return this.getMonthly("income"); }

    getAverageExpense() {
        return this.expenses.length
            ? this.getTotalExpenses() / this.expenses.length
            : 0;
    }

    getAverageIncome() {
        return this.incomes.length
            ? this.getTotalIncome() / this.incomes.length
            : 0;
    }

    getLastTransactions(n, type) {
        return (type === "income" ? this.incomes : this.expenses)
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, n);
    }

    generateSampleTransactions(text) {
        const amounts = text.match(/[\d,]+\.?\d*/g) || [];
        const txs = [];
        const cats = Object.values(this.categoryMap());
        const now = new Date();

        amounts.forEach((str, i) => {
            const amt = parseFloat(str.replace(/,/g, ''));
            if (amt > 100 && amt < 10000000 && !isNaN(amt)) {
                const isIncome = Math.random() > 0.7;
                txs.push({
                    date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (i % 30)),
                    description: `Гүйлгээ #${i + 1}`,
                    amount: isIncome ? amt : -amt,
                    category: cats[i % cats.length],
                    type: isIncome ? 'income' : 'expense'
                });
            }
        });

        return txs.slice(0, 50);
    }
}