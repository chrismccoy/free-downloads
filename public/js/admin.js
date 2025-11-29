document.addEventListener('DOMContentLoaded', () => {

    function setupConfirmation(containerId, rowSelector) {
        const container = document.getElementById(containerId);
        if (!container) return;

        container.addEventListener('click', (e) => {
            const row = e.target.closest(rowSelector);
            if (!row) return;

            const def = row.querySelector('.default-actions');
            const conf = row.querySelector('.confirm-actions');

            if (e.target.closest('.delete-init')) {
                def.classList.add('hidden');
                conf.classList.remove('hidden');
                conf.classList.add('flex');
            }

            if (e.target.closest('.delete-cancel')) {
                conf.classList.add('hidden');
                conf.classList.remove('flex');
                def.classList.remove('hidden');
            }
        });
    }

    setupConfirmation('items-list', '.item-row');
    setupConfirmation('details-area', '.detail-row');

    function setupDropzone(dropzone, input, preview, fileArrayRef, isSingle = false) {
        if (!dropzone || !input || !preview) return;

        dropzone.addEventListener('click', () => input.click());

        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('bg-neutral-200');
        });

        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('bg-neutral-200'));

        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('bg-neutral-200');
            handleFiles(e.dataTransfer.files);
        });

        input.addEventListener('change', (e) => handleFiles(e.target.files));

        function handleFiles(files) {
            if (isSingle) {
                if (files.length > 0) {
                    const dt = new DataTransfer();
                    dt.items.add(files[0]);
                    input.files = dt.files;
                    renderPreview([files[0]]);
                }
            } else {
                Array.from(files).forEach(f => fileArrayRef.push(f));

                const dt = new DataTransfer();
                fileArrayRef.forEach(f => dt.items.add(f));
                input.files = dt.files;

                renderPreview(Array.from(input.files));
            }
        }

        function renderPreview(files) {
            preview.innerHTML = '';
            files.forEach((file) => {
                const el = document.createElement('div');
                el.className = 'admin-file-preview-item';
                el.innerHTML = '<i class="fa-solid fa-file"></i> ';
                const nameEl = document.createElement('span');
                nameEl.className = 'admin-file-preview-name';
                nameEl.textContent = file.name;
                el.appendChild(nameEl);
                preview.appendChild(el);
            });
        }
    }

    const form = document.querySelector('form[enctype="multipart/form-data"]');
    if (form) {
        const imgFiles = [];
        setupDropzone(
            document.getElementById('dz-images'),
            document.getElementById('newImages'),
            document.getElementById('preview-images'),
            imgFiles
        );

        const fileRef = { value: null };
        setupDropzone(
            document.getElementById('dz-file'),
            document.getElementById('productFile'),
            document.getElementById('preview-file'),
            fileRef,
            true
        );

        const mdBtn = document.getElementById('md-trigger');
        const mdInput = document.getElementById('md-file');
        const mdText = document.querySelector('textarea[name="content"]');

        if (mdBtn && mdInput && mdText) {
            mdBtn.addEventListener('click', () => mdInput.click());
            mdInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const r = new FileReader();
                    r.onload = (ev) => mdText.value = ev.target.result;
                    r.readAsText(file);
                }
            });
        }

        document.querySelectorAll('.remove-existing').forEach(btn => {
            btn.addEventListener('click', (e) => {
               e.target.closest('.existing-item').remove();
            });
        });
    }

    const screenshotBtn = document.getElementById('btn-screenshot');

    if (screenshotBtn) {
        screenshotBtn.addEventListener('click', async (e) => {
            e.preventDefault();

            const btn = e.currentTarget;
            const itemId = btn.dataset.itemId;
            const errorContainer = document.getElementById('error-container');
            const errorMessage = document.getElementById('error-message');

            const originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin mr-2"></i> Generating...';
            btn.classList.add('opacity-50', 'cursor-not-allowed');
            btn.disabled = true;

            try {
                const response = await fetch(`/admin/items/generate-screenshot/${itemId}`, {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'X-CSRF-Token': btn.dataset.csrfToken || ''
                    }
                });

                const type = response.headers.get('content-type') || '';
                if (!type.includes('application/json')) {
                    throw new Error('Your session may have expired. Reload the page and log in again.');
                }
                const result = await response.json();

                if (result.success) {
                    window.location.reload();
                } else {
                    throw new Error(result.error || 'Unknown Error');
                }

            } catch (err) {
                btn.innerHTML = originalText;
                btn.classList.remove('opacity-50', 'cursor-not-allowed');
                btn.disabled = false;

                if (errorMessage && errorContainer) {
                    errorMessage.textContent = err.message;
                    errorContainer.classList.remove('hidden');
                } else {
                    alert(`Error: ${err.message}`);
                }
            }
        });
    }
});
