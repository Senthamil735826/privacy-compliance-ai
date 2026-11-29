const DB_NAME = 'privacy_compliance_pdf_store'
const STORE_NAME = 'pdfs'
const DB_VERSION = 1

function openPdfDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Failed to open PDF storage.'))
  })
}

export async function savePdfById(id, file) {
  if (!id || !(file instanceof Blob)) return
  try {
    const db = await openPdfDatabase()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.put({
        id,
        name: file.name || 'document.pdf',
        type: file.type || 'application/pdf',
        blob: file,
        savedAt: Date.now(),
      })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (err) {
    console.warn('Unable to persist PDF in IndexedDB:', err)
  }
}

export async function getPdfById(id) {
  if (!id) return null
  try {
    const db = await openPdfDatabase()
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(id)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (!record || !(record.blob instanceof Blob)) return null
    if (record.blob instanceof File) return record.blob
    return new File([record.blob], record.name || 'document.pdf', {
      type: record.type || 'application/pdf',
    })
  } catch (err) {
    console.warn('Unable to read PDF from IndexedDB:', err)
    return null
  }
}

export async function deletePdfById(id) {
  if (!id) return
  try {
    const db = await openPdfDatabase()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      store.delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (err) {
    console.warn('Unable to delete PDF from IndexedDB:', err)
  }
}

