import 'package:flutter/material.dart';
import 'quiz_screen.dart';

class QuizDeck {
  final String title;
  final String subtitle;
  final IconData icon;
  final List<String> questions;

  const QuizDeck({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.questions,
  });
}

const List<QuizDeck> kQuizDecks = [
  QuizDeck(
    title: 'Twin Quiz',
    subtitle: '5 friendly questions to see who takes the crown',
    icon: Icons.people_alt_rounded,
    questions: [
      'Who is more funny?',
      'Who remembers every inside joke?',
      'Who takes better photos for the group chat?',
      'Who always arrives first to plans?',
      'Who picks the best weekend snacks?',
    ],
  ),
  QuizDeck(
    title: 'Crush Test',
    subtitle: 'Friendly vibe check across 5 fun everyday picks',
    icon: Icons.auto_awesome_rounded,
    questions: [
      'Who is more likely to start a dance break?',
      'Who sends the best morning playlist?',
      'Who makes everyone laugh on a rainy day?',
      'Who plans the most fun surprise outing?',
      'Who wins at arcade games every time?',
    ],
  ),
  QuizDeck(
    title: 'Who Is More?',
    subtitle: 'Quick 5-round friendly showdown',
    icon: Icons.emoji_events_rounded,
    questions: [
      'Who is more adventurous?',
      'Who talks the most during movies?',
      'Who stays calm in a tricky puzzle?',
      'Who spends more time editing their photos?',
      'Who brings the best energy to game night?',
    ],
  ),
];

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  void _openQuiz(BuildContext context, QuizDeck deck) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => QuizScreen(deck: deck)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color(0xFFF472B6), // Pink
              Color(0xFFC084FC), // Soft Violet
              Color(0xFF7C3AED), // Deep Purple
            ],
          ),
        ),
        child: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Hero Card
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.96),
                    borderRadius: BorderRadius.circular(28),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.purple.shade900.withValues(alpha: 0.16),
                        blurRadius: 24,
                        offset: const Offset(0, 10),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'TwiTest',
                        style: TextStyle(
                          fontSize: 36,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF0F172A),
                          letterSpacing: -0.5,
                        ),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Tap to pick Option A or Option B across 5 fun friendly questions and crown the winner.',
                        style: TextStyle(
                          fontSize: 14,
                          color: Color(0xFF475569),
                          height: 1.45,
                        ),
                      ),
                      const SizedBox(height: 20),

                      // Cartoon Characters Preview Row
                      const Row(
                        children: [
                          Expanded(
                            child: CharacterBadgeCard(
                              label: 'Option A',
                              subtitle: 'Blue Hoodie',
                              isBoy: true,
                            ),
                          ),
                          SizedBox(width: 12),
                          Expanded(
                            child: CharacterBadgeCard(
                              label: 'Option B',
                              subtitle: 'Pink T-Shirt',
                              isBoy: false,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 20),

                      // Get Started Button
                      SizedBox(
                        width: double.infinity,
                        height: 52,
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [Color(0xFFEC4899), Color(0xFF9333EA)],
                            ),
                            borderRadius: BorderRadius.circular(18),
                          ),
                          child: ElevatedButton.icon(
                            onPressed: () => _openQuiz(context, kQuizDecks.first),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: Colors.transparent,
                              shadowColor: Colors.transparent,
                              foregroundColor: Colors.white,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(18),
                              ),
                            ),
                            icon: const Icon(Icons.play_arrow_rounded),
                            label: const Text(
                              'Get Started',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 24),
                const Text(
                  'Choose a Test',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 12),

                // List of Tests
                ...kQuizDecks.map(
                  (deck) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Material(
                      color: Colors.white.withValues(alpha: 0.96),
                      borderRadius: BorderRadius.circular(24),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(24),
                        onTap: () => _openQuiz(context, deck),
                        child: Padding(
                          padding: const EdgeInsets.all(18),
                          child: Row(
                            children: [
                              Container(
                                width: 48,
                                height: 48,
                                decoration: BoxDecoration(
                                  gradient: const LinearGradient(
                                    colors: [Color(0xFFEC4899), Color(0xFF9333EA)],
                                  ),
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: Icon(deck.icon, color: Colors.white),
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      deck.title,
                                      style: const TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.w800,
                                        color: Color(0xFF0F172A),
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      deck.subtitle,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: Color(0xFF64748B),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(
                                Icons.chevron_right_rounded,
                                color: Color(0xFF9333EA),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class CharacterBadgeCard extends StatelessWidget {
  final String label;
  final String subtitle;
  final bool isBoy;

  const CharacterBadgeCard({
    super.key,
    required this.label,
    required this.subtitle,
    required this.isBoy,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isBoy ? const Color(0xFFEFF6FF) : const Color(0xFFFDF2F8),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: isBoy ? const Color(0xFFBFDBFE) : const Color(0xFFFBCFE8),
        ),
      ),
      child: Column(
        children: [
          CartoonAvatar(isBoy: isBoy, size: 72),
          const SizedBox(height: 8),
          Text(
            label,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 14,
              color: Color(0xFF0F172A),
            ),
          ),
          Text(
            subtitle,
            style: const TextStyle(
              fontSize: 11,
              color: Color(0xFF64748B),
            ),
          ),
        ],
      ),
    );
  }
}

/// Custom-drawn cartoon faces matching Option A (boy, short black curly hair, blue hoodie)
/// and Option B (girl, long brown braided hair, pink t-shirt) — zero hearts.
class CartoonAvatar extends StatelessWidget {
  final bool isBoy;
  final double size;

  const CartoonAvatar({super.key, required this.isBoy, this.size = 96});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _CartoonAvatarPainter(isBoy: isBoy),
      ),
    );
  }
}

class _CartoonAvatarPainter extends CustomPainter {
  final bool isBoy;
  _CartoonAvatarPainter({required this.isBoy});

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height / 2;
    final r = size.width * 0.44;

    final bgPaint = Paint()
      ..color = isBoy ? const Color(0xFFDDD6FE) : const Color(0xFFFCE7F3);
    canvas.drawCircle(Offset(cx, cy), r, bgPaint);

    // Outfit (blue hoodie for Boy, pink t-shirt for Girl)
    final shirtPaint = Paint()
      ..color = isBoy ? const Color(0xFF2563EB) : const Color(0xFFEC4899);
    final shirtRect = RRect.fromRectAndRadius(
      Rect.fromCenter(
        center: Offset(cx, size.height * 0.86),
        width: size.width * 0.62,
        height: size.height * 0.32,
      ),
      const Radius.circular(18),
    );
    canvas.drawRRect(shirtRect, shirtPaint);

    // Hair back layer for Girl braids
    if (!isBoy) {
      final hairPaint = Paint()..color = const Color(0xFF6B3E26);
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(
            center: Offset(cx - size.width * 0.22, size.height * 0.66),
            width: size.width * 0.14,
            height: size.height * 0.36,
          ),
          const Radius.circular(10),
        ),
        hairPaint,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(
            center: Offset(cx + size.width * 0.22, size.height * 0.66),
            width: size.width * 0.14,
            height: size.height * 0.36,
          ),
          const Radius.circular(10),
        ),
        hairPaint,
      );
    }

    // Face
    final skinPaint = Paint()..color = const Color(0xFFF5C6A5);
    canvas.drawCircle(Offset(cx, size.height * 0.48), size.width * 0.23, skinPaint);

    // Hair top
    if (isBoy) {
      final curlyPaint = Paint()..color = const Color(0xFF1E1B18);
      for (final dx in [-0.14, -0.06, 0.04, 0.13]) {
        canvas.drawCircle(
          Offset(cx + size.width * dx, size.height * 0.27),
          size.width * 0.09,
          curlyPaint,
        );
      }
    } else {
      final brownHair = Paint()..color = const Color(0xFF6B3E26);
      canvas.drawArc(
        Rect.fromCenter(
          center: Offset(cx, size.height * 0.42),
          width: size.width * 0.50,
          height: size.height * 0.38,
        ),
        3.14,
        3.14,
        true,
        brownHair,
      );
    }

    // Friendly eyes
    final eyePaint = Paint()..color = const Color(0xFF0F172A);
    canvas.drawCircle(Offset(cx - size.width * 0.08, size.height * 0.47), 3.2, eyePaint);
    canvas.drawCircle(Offset(cx + size.width * 0.08, size.height * 0.47), 3.2, eyePaint);

    // Friendly smile
    final smilePaint = Paint()
      ..color = const Color(0xFF0F172A)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromCenter(
        center: Offset(cx, size.height * 0.54),
        width: size.width * 0.18,
        height: size.height * 0.12,
      ),
      0.2,
      2.7,
      false,
      smilePaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
