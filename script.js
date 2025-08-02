document.addEventListener('DOMContentLoaded', function() {
    // DOM Elements
    const paymentForm = document.getElementById('paymentForm');
    const paymentTableBody = document.getElementById('paymentTableBody');
    const rekapKelasTableBody = document.getElementById('rekapKelasTableBody');
    const totalPemasukanSpan = document.getElementById('totalPemasukan');
    const todayPemasukanSpan = document.getElementById('todayPemasukan');
    const totalSiswaSpan = document.getElementById('totalSiswa');
    const showingCountSpan = document.getElementById('showingCount');
    const totalCountSpan = document.getElementById('totalCount');
    const currentPageSpan = document.getElementById('currentPage');
    const totalPagesSpan = document.getElementById('totalPages');
    const prevPageBtn = document.getElementById('prevPage');
    const nextPageBtn = document.getElementById('nextPage');
    const resetFiltersBtn = document.getElementById('resetFilters');
    const chartCanvas = document.getElementById('paymentChart');
    const chartTypeSelect = document.getElementById('chartType');
    const siswaNamesDatalist = document.getElementById('siswaNames');
    
    // Filter elements
    const filterTanggalInput = document.getElementById('filterTanggal');
    const filterKelasInput = document.getElementById('filterKelas');
    const filterKeteranganInput = document.getElementById('filterKeterangan');
    const searchNamaInput = document.getElementById('searchNama');
    
    // Modal elements
    const modal = document.getElementById('paymentDetailModal');
    const modalContent = document.getElementById('modalContent');
    const closeModal = document.querySelector('.close-modal');
    
    // App state
    let payments = [];
    let currentPage = 1;
    const itemsPerPage = 10;
    let sortConfig = {
        key: 'tanggal',
        direction: 'desc'
    };
    
    let paymentChartInstance;
    
    // Initialize the app
    init();
    
    async function init() {
        // Load libraries dynamically
        try {
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
        } catch (error) {
            console.error('Gagal memuat library eksternal:', error);
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Gagal memuat beberapa fitur ekspor. Silakan refresh halaman.',
                confirmButtonColor: '#4361ee'
            });
        }
        
        // Set default date to today
        const today = new Date().toISOString().split('T')[0];
        const tanggalInput = document.getElementById('tanggal');
        if (tanggalInput) {
            tanggalInput.value = today;
        }
        if (filterTanggalInput) {
            filterTanggalInput.value = '';
        }
        
        // Load data
        loadPayments();
        
        // Event listeners
        if (paymentForm) paymentForm.addEventListener('submit', handleFormSubmit);
        if (paymentTableBody) paymentTableBody.addEventListener('click', handleTableActions);
        if (rekapKelasTableBody) rekapKelasTableBody.addEventListener('click', handleRekapKelasActions);
        if (resetFiltersBtn) resetFiltersBtn.addEventListener('click', resetFilters);
        if (prevPageBtn) prevPageBtn.addEventListener('click', goToPrevPage);
        if (nextPageBtn) nextPageBtn.addEventListener('click', goToNextPage);
        if (chartTypeSelect) chartTypeSelect.addEventListener('change', () => updateChart(getFilteredAndSortedPayments()));
        if (closeModal) closeModal.addEventListener('click', () => modal.classList.remove('show'));
        
        // Filter event listeners
        [filterTanggalInput, filterKelasInput, filterKeteranganInput, searchNamaInput].forEach(input => {
            if (input) input.addEventListener('input', debounce(applyFiltersAndPagination, 300));
        });
        
        // Close modal when clicking outside
        window.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('show');
            }
        });
        
        // Add sorting to table headers
        document.querySelectorAll('th[data-sortable]').forEach(header => {
            header.addEventListener('click', () => {
                const key = header.getAttribute('data-sortable');
                if (sortConfig.key === key) {
                    sortConfig.direction = sortConfig.direction === 'asc' ? 'desc' : 'asc';
                } else {
                    sortConfig.key = key;
                    sortConfig.direction = 'asc';
                }
                currentPage = 1;
                applyFiltersAndPagination();
            });
        });
    }

    // Helper functions
    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    function loadPayments() {
        try {
            const storedPayments = localStorage.getItem('payments');
            if (storedPayments) {
                payments = JSON.parse(storedPayments);
            } else {
                payments = [];
            }
        } catch (error) {
            console.error("Gagal memuat data dari localStorage:", error);
            payments = [];
        }
        applyFiltersAndPagination();
        updateSummaryCards();
        updateSiswaNamesDatalist();
    }
    
    function formatRupiah(number) {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0
        }).format(number);
    }
    
    function savePayments() {
        try {
            localStorage.setItem('payments', JSON.stringify(payments));
            updateSummaryCards();
            updateSiswaNamesDatalist();
        } catch (error) {
            console.error("Gagal menyimpan data ke localStorage:", error);
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Gagal menyimpan data. Mungkin browser Anda tidak mendukung penyimpanan lokal atau ruang penyimpanan penuh.',
                confirmButtonColor: '#4361ee'
            });
        }
    }
    
    function debounce(func, wait) {
        let timeout;
        return function(...args) {
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(this, args), wait);
        };
    }

    function updateSiswaNamesDatalist() {
        if (!siswaNamesDatalist) return;
        const uniqueNames = [...new Set(payments.map(p => p.namaSiswa))].sort();
        siswaNamesDatalist.innerHTML = uniqueNames.map(name => `<option value="${name}">`).join('');
    }
    
    // Data processing functions
    function getFilteredAndSortedPayments() {
        const filterTanggal = filterTanggalInput ? filterTanggalInput.value : '';
        const filterKelas = filterKelasInput ? filterKelasInput.value : '';
        const filterKeterangan = filterKeteranganInput ? filterKeteranganInput.value : '';
        const searchNama = searchNamaInput ? searchNamaInput.value.toLowerCase().trim() : '';
        
        const filteredData = payments.filter(payment => {
            const matchTanggal = !filterTanggal || payment.tanggal === filterTanggal;
            const matchKelas = !filterKelas || payment.kelas === filterKelas;
            const matchKeterangan = !filterKeterangan || payment.keterangan === filterKeterangan;
            const matchNama = !searchNama || payment.namaSiswa.toLowerCase().includes(searchNama);
            
            return matchTanggal && matchKelas && matchKeterangan && matchNama;
        });
        
        const sortableData = [...filteredData];
        sortableData.sort((a, b) => {
            const aValue = a[sortConfig.key];
            const bValue = b[sortConfig.key];
            
            if (aValue < bValue) {
                return sortConfig.direction === 'asc' ? -1 : 1;
            }
            if (aValue > bValue) {
                return sortConfig.direction === 'asc' ? 1 : -1;
            }
            return 0;
        });

        return sortableData;
    }
    
    function applyFiltersAndPagination() {
        if (!Array.isArray(payments)) {
            payments = [];
        }
        
        const sortedData = getFilteredAndSortedPayments();
        const paginatedData = paginateData(sortedData, currentPage, itemsPerPage);
        
        renderPayments(paginatedData);
        renderRekapPerKelas(sortedData);
        updateChart(sortedData);
        updatePagination(sortedData.length);
        updateTableHeaders();
        
        if (showingCountSpan) showingCountSpan.textContent = paginatedData.length;
        if (totalCountSpan) totalCountSpan.textContent = sortedData.length;
    }
    
    function paginateData(data, page, perPage) {
        const startIndex = (page - 1) * perPage;
        return data.slice(startIndex, startIndex + perPage);
    }
    
    // Render functions
    function renderPayments(data) {
        if (!paymentTableBody) return;
        paymentTableBody.innerHTML = '';
        
        if (data.length === 0) {
            paymentTableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-table">Belum ada data pembayaran.</td>
                </tr>
            `;
        } else {
            data.forEach((payment, index) => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${index + 1 + (currentPage - 1) * itemsPerPage}</td>
                    <td>${payment.tanggal}</td>
                    <td>${payment.namaSiswa}</td>
                    <td>${payment.kelas}</td>
                    <td>${payment.keterangan}</td>
                    <td>${formatRupiah(payment.jumlah)}</td>
                    <td>${payment.catatan || '-'}</td>
                    <td class="actions">
                        <button class="action-btn btn-view" data-id="${payment.id}" aria-label="Lihat detail pembayaran">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="action-btn btn-delete" data-id="${payment.id}" aria-label="Hapus pembayaran">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                `;
                paymentTableBody.appendChild(row);
            });
        }
    }
    
    function renderRekapPerKelas(data) {
        if (!rekapKelasTableBody) return;
        rekapKelasTableBody.innerHTML = '';
        
        const rekapData = data.reduce((acc, current) => {
            if (!acc[current.kelas]) {
                acc[current.kelas] = {
                    count: 0,
                    total: 0
                };
            }
            acc[current.kelas].count++;
            acc[current.kelas].total += current.jumlah;
            return acc;
        }, {});
        
        const kelasList = Object.keys(rekapData).sort();
        
        if (kelasList.length === 0) {
            rekapKelasTableBody.innerHTML = `
                <tr>
                    <td colspan="4" class="empty-table">Belum ada data per kelas.</td>
                </tr>
            `;
        } else {
            kelasList.forEach(kelas => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${kelas}</td>
                    <td>${rekapData[kelas].count}</td>
                    <td>${formatRupiah(rekapData[kelas].total)}</td>
                    <td>
                        <button class="action-btn btn-view" data-kelas="${kelas}" aria-label="Lihat detail kelas ${kelas}">
                            <i class="fas fa-list"></i> Lihat
                        </button>
                    </td>
                `;
                rekapKelasTableBody.appendChild(row);
            });
        }
    }
    
    function updateChart(data) {
        if (!chartCanvas) return;
        const chartType = chartTypeSelect.value;
        const aggregatedData = data.reduce((acc, current) => {
            if (!acc[current.keterangan]) {
                acc[current.keterangan] = 0;
            }
            acc[current.keterangan] += current.jumlah;
            return acc;
        }, {});
        
        const labels = Object.keys(aggregatedData);
        const values = Object.values(aggregatedData);
        
        if (paymentChartInstance) {
            paymentChartInstance.destroy();
        }
        
        if (labels.length > 0) {
            const ctx = chartCanvas.getContext('2d');
            paymentChartInstance = new Chart(ctx, {
                type: chartType,
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Total Pemasukan (Rp)',
                        data: values,
                        backgroundColor: [
                            'rgba(67, 97, 238, 0.7)',
                            'rgba(76, 201, 240, 0.7)',
                            'rgba(248, 150, 30, 0.7)',
                            'rgba(247, 37, 133, 0.7)',
                            'rgba(63, 55, 201, 0.7)',
                            'rgba(114, 214, 121, 0.7)'
                        ],
                        borderColor: [
                            'rgba(67, 97, 238, 1)',
                            'rgba(76, 201, 240, 1)',
                            'rgba(248, 150, 30, 1)',
                            'rgba(247, 37, 133, 1)',
                            'rgba(63, 55, 201, 1)',
                            'rgba(114, 214, 121, 1)'
                        ],
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: chartType === 'pie' ? 'right' : 'top',
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    let label = context.label || '';
                                    if (label) {
                                        label += ': ';
                                    }
                                    if (context.parsed !== null) {
                                        label += formatRupiah(context.parsed);
                                    }
                                    return label;
                                }
                            }
                        }
                    },
                    scales: chartType !== 'pie' ? {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                callback: function(value) {
                                    return formatRupiah(value);
                                }
                            }
                        }
                    } : {}
                }
            });
        }
    }
    
    function updateSummaryCards() {
        const totalPemasukan = payments.reduce((sum, payment) => sum + payment.jumlah, 0);
        if (totalPemasukanSpan) totalPemasukanSpan.textContent = formatRupiah(totalPemasukan);
        
        const today = new Date().toISOString().split('T')[0];
        const todayPemasukan = payments
            .filter(p => p.tanggal === today)
            .reduce((sum, payment) => sum + payment.jumlah, 0);
        if (todayPemasukanSpan) todayPemasukanSpan.textContent = formatRupiah(todayPemasukan);
        
        const uniqueStudents = [...new Set(payments.map(p => p.namaSiswa))];
        if (totalSiswaSpan) totalSiswaSpan.textContent = uniqueStudents.length;
    }
    
    function updatePagination(totalItems) {
        const totalPages = Math.ceil(totalItems / itemsPerPage);
        
        if (currentPageSpan) currentPageSpan.textContent = currentPage;
        if (totalPagesSpan) totalPagesSpan.textContent = totalPages;
        
        if (prevPageBtn) prevPageBtn.disabled = currentPage === 1;
        if (nextPageBtn) nextPageBtn.disabled = currentPage >= totalPages || totalPages === 0;
    }

    function updateTableHeaders() {
        document.querySelectorAll('th[data-sortable]').forEach(header => {
            header.classList.remove('sorted-asc', 'sorted-desc');
            const icon = header.querySelector('i.fas');
            if (icon) {
                icon.className = 'fas fa-sort';
            }

            if (header.getAttribute('data-sortable') === sortConfig.key) {
                header.classList.add(`sorted-${sortConfig.direction}`);
                if (icon) {
                    icon.className = `fas fa-sort-${sortConfig.direction === 'asc' ? 'up' : 'down'}`;
                }
            }
        });
    }
    
    // Event handlers
    function handleFormSubmit(e) {
        e.preventDefault();
        
        const tanggal = document.getElementById('tanggal').value;
        const namaSiswa = document.getElementById('namaSiswa').value.trim();
        const kelas = document.getElementById('kelas').value;
        const keterangan = document.getElementById('keterangan').value;
        const jumlahInput = document.getElementById('jumlah');
        const jumlah = parseInt(jumlahInput.value);
        const catatan = document.getElementById('catatan').value.trim();
        
        if (!tanggal || namaSiswa === '' || !kelas || !keterangan || isNaN(jumlah) || jumlah <= 0) {
            Swal.fire({
                icon: 'error',
                title: 'Data tidak lengkap',
                text: 'Harap isi semua kolom yang diperlukan dengan data yang valid.',
                confirmButtonColor: '#4361ee'
            });
            return;
        }
        
        try {
            const newPayment = {
                id: Date.now().toString(),
                tanggal,
                namaSiswa,
                kelas,
                keterangan,
                jumlah,
                catatan: catatan || null
            };
            
            payments.push(newPayment);
            savePayments();
            applyFiltersAndPagination();
            paymentForm.reset();
            
            const tanggalField = document.getElementById('tanggal');
            if (tanggalField) tanggalField.value = new Date().toISOString().split('T')[0];
            
            Swal.fire({
                icon: 'success',
                title: 'Berhasil!',
                text: 'Data pembayaran berhasil ditambahkan.',
                confirmButtonColor: '#4361ee',
                timer: 1500
            });
        } catch (error) {
            console.error('Gagal menyimpan pembayaran:', error);
            Swal.fire({
                icon: 'error',
                title: 'Gagal Menyimpan',
                text: 'Terjadi kesalahan saat menyimpan data. Periksa konsol untuk detailnya.',
                confirmButtonColor: '#4361ee'
            });
        }
    }
    
    function handleTableActions(e) {
        const target = e.target.closest('.action-btn');
        if (!target) return;
        
        const paymentId = target.getAttribute('data-id');
        
        if (target.classList.contains('btn-view')) {
            showPaymentDetail(paymentId);
        } else if (target.classList.contains('btn-delete')) {
            if (paymentId) {
                deletePayment(paymentId);
            }
        }
    }
    
    function handleRekapKelasActions(e) {
        const target = e.target.closest('.action-btn');
        if (!target) return;
        
        const kelas = target.getAttribute('data-kelas');
        if (kelas) {
            filterByKelas(kelas);
        }
    }
    
    function showPaymentDetail(paymentId) {
        const payment = payments.find(p => p.id === paymentId);
        if (!payment || !modal || !modalContent) return;
        
        modalContent.innerHTML = `
            <div class="detail-group">
                <label>Tanggal:</label>
                <p>${payment.tanggal}</p>
            </div>
            <div class="detail-group">
                <label>Nama Siswa:</label>
                <p>${payment.namaSiswa}</p>
            </div>
            <div class="detail-group">
                <label>Kelas:</label>
                <p>${payment.kelas}</p>
            </div>
            <div class="detail-group">
                <label>Keterangan:</label>
                <p>${payment.keterangan}</p>
            </div>
            <div class="detail-group">
                <label>Jumlah:</label>
                <p>${formatRupiah(payment.jumlah)}</p>
            </div>
            <div class="detail-group">
                <label>Catatan:</label>
                <p>${payment.catatan || '-'}</p>
            </div>
        `;
        
        modal.classList.add('show');
    }
    
    function filterByKelas(kelas) {
        if (!filterKelasInput) return;
        filterKelasInput.value = kelas;
        currentPage = 1;
        applyFiltersAndPagination();
    }
    
    function deletePayment(paymentId) {
        Swal.fire({
            title: 'Apakah Anda yakin?',
            text: "Data yang dihapus tidak dapat dikembalikan!",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#4361ee',
            cancelButtonColor: '#6c757d',
            confirmButtonText: 'Ya, hapus!',
            cancelButtonText: 'Batal'
        }).then((result) => {
            if (result.isConfirmed) {
                const initialLength = payments.length;
                payments = payments.filter(p => p.id !== paymentId);

                if (payments.length < initialLength) {
                    savePayments();
                    applyFiltersAndPagination();
                    
                    Swal.fire({
                        icon: 'success',
                        title: 'Terhapus!',
                        text: 'Data pembayaran telah dihapus.',
                        confirmButtonColor: '#4361ee',
                        timer: 1500
                    });
                } else {
                    Swal.fire({
                        icon: 'error',
                        title: 'Gagal!',
                        text: 'Data tidak ditemukan.',
                        confirmButtonColor: '#4361ee'
                    });
                }
            }
        });
    }
    
    function resetFilters() {
        if (filterTanggalInput) filterTanggalInput.value = '';
        if (filterKelasInput) filterKelasInput.value = '';
        if (filterKeteranganInput) filterKeteranganInput.value = '';
        if (searchNamaInput) searchNamaInput.value = '';
        currentPage = 1;
        applyFiltersAndPagination();
    }
    
    function goToPrevPage() {
        if (currentPage > 1) {
            currentPage--;
            applyFiltersAndPagination();
        }
    }
    
    function goToNextPage() {
        const totalPages = Math.ceil(getFilteredAndSortedPayments().length / itemsPerPage);
        if (currentPage < totalPages) {
            currentPage++;
            applyFiltersAndPagination();
        }
    }

    // Fungsi untuk membersihkan data yang rusak di localStorage
    window.cleanCorruptData = function() {
        Swal.fire({
            title: 'Apakah Anda yakin?',
            text: "Ini akan mencoba menghapus data yang rusak dari penyimpanan lokal. Data yang tidak valid akan hilang!",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#6c757d',
            confirmButtonText: 'Ya, bersihkan!',
            cancelButtonText: 'Batal'
        }).then((result) => {
            if (result.isConfirmed) {
                try {
                    const storedPayments = localStorage.getItem('payments');
                    if (!storedPayments) {
                        Swal.fire({ icon: 'info', title: 'Selesai', text: 'Tidak ada data yang perlu dibersihkan.', confirmButtonColor: '#4361ee' });
                        return;
                    }

                    let paymentsArray;
                    try {
                        paymentsArray = JSON.parse(storedPayments);
                    } catch (e) {
                        console.error('Data di localStorage rusak. Mengosongkan data...');
                        localStorage.removeItem('payments');
                        payments = [];
                        applyFiltersAndPagination();
                        updateSummaryCards();
                        Swal.fire({ icon: 'warning', title: 'Data Direset', text: 'Data pembayaran ditemukan rusak dan telah direset.', confirmButtonColor: '#4361ee' });
                        return;
                    }

                    const cleanPayments = paymentsArray.filter(p => p && p.id && p.tanggal && p.namaSiswa && p.kelas && p.keterangan && p.jumlah);
                    
                    if (cleanPayments.length < paymentsArray.length) {
                        const deletedCount = paymentsArray.length - cleanPayments.length;
                        payments = cleanPayments;
                        savePayments();
                        applyFiltersAndPagination();
                        Swal.fire({
                            icon: 'success',
                            title: 'Pembersihan Selesai',
                            text: `Berhasil menghapus ${deletedCount} data yang rusak.`,
                            confirmButtonColor: '#4361ee'
                        });
                    } else {
                        Swal.fire({ icon: 'info', title: 'Selesai', text: 'Tidak ada data yang rusak ditemukan.', confirmButtonColor: '#4361ee' });
                    }
                } catch (error) {
                    console.error('Error saat mencoba membersihkan data:', error);
                    Swal.fire({ icon: 'error', title: 'Gagal', text: 'Terjadi kesalahan saat membersihkan data.', confirmButtonColor: '#4361ee' });
                }
            }
        });
    }

    // Export functions
    window.exportToExcel = function() {
        if (typeof XLSX === 'undefined') {
            Swal.fire({ icon: 'error', title: 'Error', text: 'Library XLSX belum dimuat. Coba refresh halaman.' });
            return;
        }

        if (payments.length === 0) {
            Swal.fire({ icon: 'error', title: 'Tidak ada data', text: 'Tidak ada data pembayaran untuk diekspor!', confirmButtonColor: '#4361ee' });
            return;
        }
        
        const dataForExport = payments.map(p => ({
            'Tanggal': p.tanggal,
            'Nama Siswa': p.namaSiswa,
            'Kelas': p.kelas,
            'Keterangan': p.keterangan,
            'Jumlah (Rp)': p.jumlah,
            'Catatan': p.catatan || ''
        }));
        
        const worksheet = XLSX.utils.json_to_sheet(dataForExport);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Pembayaran');
        
        const filename = `rekap_pembayaran_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(workbook, filename);
        
        Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Data berhasil diekspor ke Excel.', confirmButtonColor: '#4361ee', timer: 1500 });
    };

    window.exportToPdf = async function() {
        if (typeof html2canvas === 'undefined' || typeof jspdf === 'undefined') {
            Swal.fire({ icon: 'error', title: 'Error', text: 'Library PDF belum dimuat. Coba refresh halaman.' });
            return;
        }

        Swal.fire({
            title: 'Membuat file PDF...',
            text: 'Mohon tunggu, ini mungkin memerlukan beberapa saat.',
            allowOutsideClick: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });
        
        try {
            const { jsPDF } = window.jspdf;
            const element = document.querySelector('.table-section');
            if (!element) throw new Error('Element to print not found.');
            
            const canvas = await html2canvas(element, { scale: 2 });
            const imgData = canvas.toDataURL('image/jpeg', 1.0);
            const pdf = new jsPDF('p', 'mm', 'a4');
            const imgProps = pdf.getImageProperties(imgData);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

            pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`rekap_pembayaran_${new Date().toISOString().split('T')[0]}.pdf`);

            Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Data berhasil diekspor ke PDF.', confirmButtonColor: '#4361ee', timer: 1500 });
        } catch (error) {
            Swal.fire({ icon: 'error', title: 'Gagal!', text: 'Terjadi kesalahan saat membuat file PDF: ' + error.message, confirmButtonColor: '#4361ee' });
        }
    };
});