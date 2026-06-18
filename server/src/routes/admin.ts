/**
 * Admin routes for knowledge base management
 */
import { Router, Response } from 'express';
import { auth, AuthRequest } from '../middleware/auth';
import KnowledgeDocument from '../models/KnowledgeDocument';
import { addKnowledgeDocument, getKnowledgeBaseOverview, syncKnowledgeBaseIfNeeded } from '../services/ai/knowledgeSyncService';
import { syncAwsPricing, getSyncableServices } from '../services/ai/pricingSync';
import { searchAwsDocs } from '../services/ai/awsDocsBridge';

const router = Router();

/**
 * GET /api/admin/kb
 * Get knowledge base overview with freshness info
 */
router.get('/kb', auth, async (req: AuthRequest, res: Response) => {
  try {
    const overview = await getKnowledgeBaseOverview();
    res.json(overview);
  } catch (error) {
    console.error('KB overview error:', error);
    res.status(500).json({ error: 'Failed to get KB overview' });
  }
});

/**
 * GET /api/admin/kb/list
 * List all knowledge base documents (without embeddings)
 */
router.get('/kb/list', auth, async (req: AuthRequest, res: Response) => {
  try {
    const { provider, category } = req.query;
    const query: any = {};
    if (provider) query.provider = provider;
    if (category) query.category = category;

    const docs = await KnowledgeDocument.find(query)
      .select('-embedding')
      .sort({ provider: 1, title: 1 })
      .lean();

    res.json({ documents: docs, total: docs.length });
  } catch (error) {
    console.error('KB list error:', error);
    res.status(500).json({ error: 'Failed to list KB documents' });
  }
});

/**
 * POST /api/admin/kb/add
 * Add or update a knowledge base document
 */
router.post('/kb/add', auth, async (req: AuthRequest, res: Response) => {
  try {
    const { title, content, category, provider, metadata } = req.body;

    if (!title || !content) {
      res.status(400).json({ error: 'Title and content are required' });
      return;
    }

    const result = await addKnowledgeDocument({
      title,
      content,
      category: category || 'pricing',
      provider: provider || 'general',
      metadata,
    });

    if (result.success) {
      res.json({ success: true, id: result.id });
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    console.error('KB add error:', error);
    res.status(500).json({ error: 'Failed to add document' });
  }
});

/**
 * DELETE /api/admin/kb/:id
 * Delete a knowledge base document
 */
router.delete('/kb/:id', auth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await KnowledgeDocument.findByIdAndDelete(req.params.id);
    if (!result) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    res.json({ success: true, deleted: result.title });
  } catch (error) {
    console.error('KB delete error:', error);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

/**
 * POST /api/admin/kb/sync
 * Force a knowledge base sync (add any new documents from codebase)
 */
router.post('/kb/sync', auth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await syncKnowledgeBaseIfNeeded();
    res.json(result);
  } catch (error) {
    console.error('KB sync error:', error);
    res.status(500).json({ error: 'Failed to sync KB' });
  }
});

/**
 * POST /api/admin/kb/sync-pricing
 * Fetch live pricing from AWS Bulk Pricing API and update KB
 */
router.post('/kb/sync-pricing', auth, async (req: AuthRequest, res: Response) => {
  try {
    const { regions } = req.body;
    const results = await syncAwsPricing(regions || ['us-east-1']);
    const successCount = results.filter(r => r.status === 'success').length;
    res.json({
      success: true,
      message: `Updated ${successCount}/${results.length} pricing documents`,
      details: results,
      syncableServices: getSyncableServices(),
    });
  } catch (error) {
    console.error('Pricing sync error:', error);
    res.status(500).json({ error: 'Failed to sync pricing' });
  }
});

/**
 * POST /api/admin/kb/search-docs
 * Search official AWS documentation and optionally add to KB
 */
router.post('/kb/search-docs', auth, async (req: AuthRequest, res: Response) => {
  try {
    const { query, addToKb } = req.body;
    if (!query) {
      res.status(400).json({ error: 'Query is required' });
      return;
    }

    const results = await searchAwsDocs(query);

    if (addToKb && results.length > 0) {
      const added: string[] = [];
      for (const doc of results.slice(0, 3)) {
        const result = await addKnowledgeDocument({
          category: 'best-practice',
          provider: 'aws',
          title: doc.title,
          content: doc.content,
          metadata: { source: doc.source },
        });
        if (result.success) added.push(doc.title);
      }
      res.json({ results, addedToKb: added });
    } else {
      res.json({ results });
    }
  } catch (error) {
    console.error('AWS docs search error:', error);
    res.status(500).json({ error: 'Failed to search AWS docs' });
  }
});

export default router;

