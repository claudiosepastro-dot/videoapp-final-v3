import 'dart:async';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:video_player/video_player.dart';
import 'package:chewie/chewie.dart';
import '../services/video_service.dart';
import 'package:intl/intl.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  final _supabase = Supabase.instance.client;
  final _videoService = VideoService();
  List<Map<String, dynamic>> _videos = [];
  bool _loading = true;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _fetchVideos();
    _startPolling();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _startPolling() {
    _timer = Timer.periodic(const Duration(seconds: 5), (timer) {
      final pendingVideos = _videos.where((v) => v['status'] == 'pending' || v['status'] == 'starting').toList();
      if (pendingVideos.isNotEmpty) {
        _checkPendingVideos(pendingVideos);
      }
    });
  }

  Future<void> _fetchVideos() async {
    try {
      final user = _supabase.auth.currentUser;
      if (user == null) return;

      final data = await _supabase
          .from('videos')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', ascending: false);

      if (mounted) {
        setState(() {
          _videos = List<Map<String, dynamic>>.from(data);
          _loading = false;
        });
      }
    } catch (e) {
      // Handle error
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _checkPendingVideos(List<Map<String, dynamic>> pendingVideos) async {
    for (final video in pendingVideos) {
      final taskId = video['task_id'];
      if (taskId == null) continue;

      try {
        final result = await _videoService.getResult(taskId);
        final status = result['data']?['status'];
        final progress = result['data']?['progress'];

        // Update progress in real-time
        if (progress != null && mounted) {
          setState(() {
            final index = _videos.indexWhere((v) => v['id'] == video['id']);
            if (index != -1) {
              _videos[index] = {..._videos[index], 'progress': progress};
            }
          });
        }

        if (status == 'succeeded') {
          final videoUrl = result['data']?['results']?[0]?['url'];
          
          await _supabase.from('videos').update({
            'status': 'completed',
            'video_url': videoUrl,
          }).eq('id', video['id']);

          // Refresh list or update local
          _fetchVideos(); // Simple refresh
        } else if (status == 'failed') {
             await _supabase.from('videos').update({
            'status': 'failed',
          }).eq('id', video['id']);
           _fetchVideos();
        }
      } catch (e) {
        debugPrint('Polling error: $e');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_videos.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.history, size: 64, color: Colors.white.withOpacity(0.2)),
            const SizedBox(height: 16),
            const Text('No generation history.', style: TextStyle(color: Colors.white54)),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _fetchVideos,
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: _videos.length,
        itemBuilder: (context, index) {
          final video = _videos[index];
          return VideoHistoryItem(video: video);
        },
      ),
    );
  }
}

class VideoHistoryItem extends StatefulWidget {
  final Map<String, dynamic> video;

  const VideoHistoryItem({super.key, required this.video});

  @override
  State<VideoHistoryItem> createState() => _VideoHistoryItemState();
}

class _VideoHistoryItemState extends State<VideoHistoryItem> {
  VideoPlayerController? _videoPlayerController;
  ChewieController? _chewieController;
  bool _isPlaying = false;

  @override
  void dispose() {
    _videoPlayerController?.dispose();
    _chewieController?.dispose();
    super.dispose();
  }

  void _initVideo() async {
    if (_videoPlayerController != null) return;
    
    final url = widget.video['video_url'];
    if (url == null) return;

    _videoPlayerController = VideoPlayerController.networkUrl(Uri.parse(url));
    await _videoPlayerController!.initialize();
    
    _chewieController = ChewieController(
      videoPlayerController: _videoPlayerController!,
      aspectRatio: _videoPlayerController!.value.aspectRatio,
      autoPlay: true,
      looping: true,
       errorBuilder: (context, errorMessage) {
        return Center(
          child: Text(
            errorMessage,
            style: const TextStyle(color: Colors.white),
          ),
        );
      },
    );

    if (mounted) {
      setState(() {
        _isPlaying = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = widget.video['status'];
    final prompt = widget.video['prompt'];
    final createdAt = DateTime.parse(widget.video['created_at']);
    final dateStr = DateFormat.yMMMd().add_jm().format(createdAt.toLocal());
    final videoUrl = widget.video['video_url'];

    return Card(
      margin: const EdgeInsets.only(bottom: 16),
      clipBehavior: Clip.antiAlias,
      elevation: 4,
      color: const Color(0xFF1E293B),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 16 / 9,
            child: Container(
              color: Colors.black,
              child: status == 'completed'
                  ? _isPlaying && _chewieController != null
                      ? Chewie(controller: _chewieController!)
                      : Stack(
                          alignment: Alignment.center,
                          fit: StackFit.expand,
                          children: [
                            // Placeholder or ref image if we had separate column
                            // Since we don't distinguish ref image from video_url clearly until complete
                            // just show black bg or maybe an icon
                            Container(color: Colors.black26),
                            IconButton(
                              onPressed: _initVideo,
                              icon: const Icon(Icons.play_circle_fill, size: 64, color: Colors.white70),
                            ),
                          ],
                        )
                  : status == 'failed'
                      ? const Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.error_outline, color: Colors.redAccent, size: 48),
                            SizedBox(height: 8),
                            Text('Generation Failed', style: TextStyle(color: Colors.redAccent)),
                          ],
                        )
                      : Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const CircularProgressIndicator(color: Color(0xFF8B5CF6)),
                            const SizedBox(height: 16),
                            Text(
                              status == 'starting' ? 'Starting...' : 'Generating...',
                              style: const TextStyle(color: Color(0xFF8B5CF6)),
                            ),
                            if (widget.video['progress'] != null)
                              Padding(
                                padding: const EdgeInsets.only(top: 8),
                                child: Text(
                                  '${widget.video['progress']}%',
                                  style: const TextStyle(
                                    color: Color(0xFF8B5CF6),
                                    fontWeight: FontWeight.bold,
                                    fontSize: 18,
                                  ),
                                ),
                              ),
                          ],
                        ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  prompt,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w500),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(dateStr, style: const TextStyle(color: Colors.white54, fontSize: 12)),
                    if (status == 'completed' && videoUrl != null)
                      TextButton.icon(
                        onPressed: () async {
                          try {
                            final uri = Uri.parse(videoUrl);
                            // On Android, use externalNonBrowserApplication to trigger download
                            final canLaunch = await canLaunchUrl(uri);
                            if (canLaunch) {
                              await launchUrl(
                                uri,
                                mode: LaunchMode.externalNonBrowserApplication,
                              );
                            } else {
                              // Fallback: try with external application
                              await launchUrl(
                                uri,
                                mode: LaunchMode.externalApplication,
                              );
                            }
                          } catch (e) {
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(content: Text('Failed to download: $e')),
                              );
                            }
                          }
                        },
                        icon: const Icon(Icons.download, size: 16),
                        label: const Text('Download'),
                        style: TextButton.styleFrom(
                          foregroundColor: const Color(0xFF8B5CF6),
                          padding: EdgeInsets.zero,
                          minimumSize: const Size(0, 0),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
