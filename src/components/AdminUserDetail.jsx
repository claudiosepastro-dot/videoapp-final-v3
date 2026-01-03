import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { X, Calendar, Coins, Image as ImageIcon, Video as VideoIcon, Loader2 } from 'lucide-react'

export default function AdminUserDetail({ user, onClose }) {
    const [activeTab, setActiveTab] = useState('history') // 'history' or 'gallery'
    const [transactions, setTransactions] = useState([])
    const [videos, setVideos] = useState([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (user) {
            fetchData()
        }
    }, [user, activeTab])

    const fetchData = async () => {
        setLoading(true)
        try {
            if (activeTab === 'history') {
                const { data, error } = await supabase
                    .from('credit_transactions')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false })

                if (error) throw error
                setTransactions(data || [])
            } else {
                const { data, error } = await supabase
                    .from('videos')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false })

                if (error) throw error
                setVideos(data || [])
            }
        } catch (err) {
            console.error("Error fetching data:", err)
        } finally {
            setLoading(false)
        }
    }

    if (!user) return null

    return (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
            <div className="bg-bg-primary w-full max-w-4xl rounded-lg shadow-2xl border border-border max-h-[90vh] flex flex-col">

                {/* Header */}
                <div className="p-6 border-b border-border flex justify-between items-start">
                    <div>
                        <h2 className="text-2xl font-bold flex items-center gap-2">
                            {user.email}
                        </h2>
                        <div className="flex items-center gap-4 mt-2 text-sm text-text-secondary">
                            <span className="flex items-center gap-1">
                                <Coins size={14} className="text-yellow-500" />
                                Balance: <span className="font-mono text-text-primary ml-1">{user.credits ?? 0}</span>
                            </span>
                            <span className="flex items-center gap-1">
                                <Calendar size={14} />
                                Joined: {new Date(user.created_at).toLocaleDateString()}
                            </span>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-text-secondary hover:text-text-primary">
                        <X size={24} />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-border">
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'history'
                            ? 'border-accent text-accent bg-accent/5'
                            : 'border-transparent text-text-secondary hover:text-text-primary'
                            }`}
                    >
                        Credit History
                    </button>
                    <button
                        onClick={() => setActiveTab('gallery')}
                        className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'gallery'
                            ? 'border-accent text-accent bg-accent/5'
                            : 'border-transparent text-text-secondary hover:text-text-primary'
                            }`}
                    >
                        Generated Videos
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 min-h-[400px]">
                    {loading ? (
                        <div className="flex items-center justify-center h-full text-text-secondary">
                            <Loader2 className="animate-spin mr-2" /> Loading...
                        </div>
                    ) : activeTab === 'history' ? (
                        /* TRANSACTION HISTORY */
                        transactions.length === 0 ? (
                            <div className="text-center text-text-secondary py-12">No transactions found.</div>
                        ) : (
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-border text-text-secondary text-xs uppercase tracking-wider">
                                        <th className="p-3">Date</th>
                                        <th className="p-3">Description</th>
                                        <th className="p-3 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="text-sm">
                                    {transactions.map(tx => (
                                        <tr key={tx.id} className="border-b border-border last:border-0 hover:bg-bg-secondary/30">
                                            <td className="p-3 text-text-secondary">
                                                {new Date(tx.created_at).toLocaleString()}
                                            </td>
                                            <td className="p-3 font-medium">
                                                {tx.description}
                                            </td>
                                            <td className={`p-3 text-right font-mono font-bold ${tx.amount > 0 ? 'text-green-400' : 'text-red-400'
                                                }`}>
                                                {tx.amount > 0 ? '+' : ''}{tx.amount}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )
                    ) : (
                        /* VIDEO GALLERY */
                        videos.length === 0 ? (
                            <div className="text-center text-text-secondary py-12">No videos generated yet.</div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {videos.map(video => (
                                    <div key={video.id} className="bg-bg-secondary rounded p-3 border border-border">
                                        <div className="aspect-video bg-black/50 rounded mb-2 overflow-hidden flex items-center justify-center relative">
                                            {video.video_url ? (
                                                <img
                                                    src={video.video_url}
                                                    alt="Source or Result"
                                                    className="w-full h-full object-cover opacity-80 hover:opacity-100 transition-opacity"
                                                />
                                            ) : (
                                                <div className="text-text-secondary flex flex-col items-center">
                                                    <VideoIcon size={24} className="mb-1" />
                                                    <span className="text-xs">No Preview</span>
                                                </div>
                                            )}
                                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded text-xs font-bold bg-black/60 capitalize">
                                                {video.status}
                                            </div>
                                        </div>
                                        <p className="text-sm text-text-primary mb-2 font-medium" title={video.prompt}>
                                            "{video.prompt}"
                                        </p>
                                        <div className="text-xs text-text-secondary flex justify-between">
                                            <span>{new Date(video.created_at).toLocaleDateString()}</span>
                                            <span className="font-mono text-accent">{video.task_id.slice(0, 8)}...</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}
                </div>
            </div>
        </div>
    )
}
